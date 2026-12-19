"use server";
// Server side of the "Ask Mama" bot. Chat history lives in the browser; the only DB write is a topic
// the user explicitly creates from a suggestion.
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asc, count, eq, and, isNotNull, gt } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { requireDashboard } from "@/app/guard";
import { posts, topics } from "@/lib/schema";
import { checkPost, isBlocked, type Violation } from "@/lib/guardrails";
import { askGemini, cleanHistory, stateSummary, systemPrompt, validSuggestion, type Reply } from "@/lib/assistant";
import { rateLimit, ipFrom } from "@/lib/rate-limit";
import { fmtIST } from "@/lib/time";

const allowChat = rateLimit({ max: 20, windowMs: 5 * 60_000 });
const allowCreate = rateLimit({ max: 10, windowMs: 5 * 60_000 });

export type AskResult =
  | ({ ok: true; checks: { blocked: boolean; violations: Violation[] } | null } & Reply)
  | { ok: false; error: string };

async function liveState(): Promise<string> {
  try {
    const db = await getDb();
    const [statusCounts, upcoming, publishedByPillar] = await Promise.all([
      db.select({ status: posts.status, n: count() }).from(posts).groupBy(posts.status),
      db.select({ channel: posts.channel, at: posts.scheduledAt, title: topics.title }).from(posts)
        .innerJoin(topics, eq(posts.topicId, topics.id))
        .where(and(eq(posts.status, "scheduled"), isNotNull(posts.scheduledAt), gt(posts.scheduledAt, new Date())))
        .orderBy(asc(posts.scheduledAt)).limit(5),
      db.select({ pillar: topics.pillar, n: count() }).from(posts)
        .innerJoin(topics, eq(posts.topicId, topics.id)).where(eq(posts.status, "published")).groupBy(topics.pillar),
    ]);
    return stateSummary({ statusCounts, publishedByPillar, upcoming: upcoming.map((u) => ({ channel: u.channel, title: u.title, when: fmtIST(u.at) })) });
  } catch {
    return "Database unavailable right now.";
  }
}

export async function askAssistant(history: unknown): Promise<AskResult> {
  await requireDashboard();
  if (!allowChat(ipFrom(await headers()))) return { ok: false, error: "That is a lot of questions! Give me a few minutes." };
  const turns = cleanHistory(history);
  if (!turns.length) return { ok: false, error: "Type a question first." };
  try {
    const r = await askGemini(systemPrompt(await liveState()), turns);
    const violations = r.draft ? checkPost(r.draft) : null;
    return { ok: true, ...r, checks: violations && { blocked: isBlocked(violations), violations } };
  } catch (e) {
    return { ok: false, error: e instanceof Error && e.message.length < 200 ? e.message : "Something went wrong. Try again." };
  }
}

export async function createTopicFromAssistant(form: FormData) {
  await requireDashboard();
  if (!allowCreate(ipFrom(await headers()))) redirect("/create?error=" + encodeURIComponent("Too many new topics, wait a few minutes."));
  const t = validSuggestion({ title: form.get("title"), pillar: form.get("pillar"), sku: form.get("sku") || null });
  if (!t) redirect("/create?error=" + encodeURIComponent("That topic suggestion was not valid."));
  const db = await getDb();
  const [{ id }] = await db.insert(topics).values({ title: t.title, pillar: t.pillar, productSku: t.sku }).returning({ id: topics.id });
  revalidatePath("/", "layout");
  redirect(`/create?topic=${id}`);
}
