"use server";
// Every button in the UI calls one of these. They are the app's write API.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { requireDashboard } from "@/app/guard";
import { posts, topics } from "@/lib/schema";
import { generatePost } from "@/lib/generate";
import { autoApproval, checkPost, isBlocked } from "@/lib/guardrails";
import { publishDue } from "@/lib/publish";
import { CHANNELS, PILLARS, isLive, type Channel } from "@/lib/brand";
import { nextSlotIST, parseIST } from "@/lib/time";
import { headers } from "next/headers";
import { generateImage, imagePrompt, removeImage, saveImage } from "@/lib/image";
import { brandImage } from "@/lib/brand-image";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const done = () => revalidatePath("/", "layout");

async function loadPost(id: string) {
  const db = await getDb();
  const [row] = await db.select({ post: posts, topic: topics }).from(posts).innerJoin(topics, eq(posts.topicId, topics.id)).where(eq(posts.id, id));
  if (!row) throw new Error("Post not found.");
  return { db, ...row };
}

// Generate one post; if it breaks a brand rule, give the AI exactly one more go with the problems listed.
async function generateChecked(channel: Channel, topic: { title: string; pillar: string; productSku: string | null }) {
  const input = { channel, topic: topic.title, pillar: topic.pillar, sku: topic.productSku };
  let body = await generatePost(input);
  const v = checkPost({ channel, body, sku: topic.productSku });
  if (isBlocked(v)) body = await generatePost({ ...input, fixes: v.map((x) => x.message) });
  return body;
}

export async function generateAction(form: FormData) {
  await requireDashboard();
  const db = await getDb();
  const channels = form.getAll("channels").map(String).filter((c): c is Channel => (CHANNELS as readonly string[]).includes(c));
  if (!channels.length) redirect("/create?error=" + encodeURIComponent("Pick at least one channel."));

  let topicId = Number(str(form, "topicId")) || 0;
  const newTitle = str(form, "newTitle");
  const sku = str(form, "sku") || null;
  if (newTitle) {
    const pillar = PILLARS.some((p) => p.name === str(form, "pillar")) ? str(form, "pillar") : "Snack moments";
    [{ id: topicId }] = await db.insert(topics).values({ title: newTitle.slice(0, 200), pillar, productSku: sku }).returning({ id: topics.id });
  } else if (topicId && sku) {
    await db.update(topics).set({ productSku: sku }).where(eq(topics.id, topicId));
  }
  const [topic] = await db.select().from(topics).where(eq(topics.id, topicId));
  if (!topic) redirect("/create?error=" + encodeURIComponent("Pick a topic or type a new one."));

  const results = await Promise.allSettled(channels.map((c) => generateChecked(c, topic)));
  const errors: string[] = [];
  let auto = 0;
  const slot = nextSlotIST(new Date());
  for (const [i, r] of results.entries()) {
    if (r.status === "rejected") { errors.push(`${channels[i]}: ${(r.reason as Error).message}`); continue; }
    const id = crypto.randomUUID();
    const status = autoApproval(topic.pillar, channels[i], checkPost({ channel: channels[i], body: r.value, sku: topic.productSku })) ?? "draft";
    if (status !== "draft") auto++;
    await db.insert(posts).values({ id, topicId, channel: channels[i], body: r.value, status, scheduledAt: status === "scheduled" ? slot : null, idempotencyKey: `${id}:${channels[i]}` });
  }
  await db.update(topics).set({ status: "used" }).where(eq(topics.id, topicId));
  done();
  redirect(`/create?topic=${topicId}` + (auto ? `&auto=${auto}` : "") + (errors.length ? "&error=" + encodeURIComponent(errors.join(" | ")) : ""));
}

export async function saveBodyAction(form: FormData) {
  await requireDashboard();
  const { db, post } = await loadPost(str(form, "id"));
  if (post.status === "published" || post.status === "publishing") return;
  // Any edit sends the post back to draft: it must be re-checked and re-approved.
  await db.update(posts).set({ body: str(form, "body"), status: "draft", scheduledAt: null, updatedAt: new Date() }).where(eq(posts.id, post.id));
  done();
}

export async function regenerateAction(form: FormData) {
  await requireDashboard();
  const { db, post, topic } = await loadPost(str(form, "id"));
  if (post.status !== "draft") return;
  const v = checkPost({ channel: post.channel as Channel, body: post.body, sku: topic.productSku });
  const body = await generatePost({ channel: post.channel as Channel, topic: topic.title, pillar: topic.pillar, sku: topic.productSku, fixes: v.map((x) => x.message) });
  await db.update(posts).set({ body, updatedAt: new Date() }).where(eq(posts.id, post.id));
  done();
}

export async function approveAction(form: FormData) {
  await requireDashboard();
  const { db, post, topic } = await loadPost(str(form, "id"));
  if (isBlocked(checkPost({ channel: post.channel as Channel, body: post.body, sku: topic.productSku }))) return; // UI hides the button too
  await db.update(posts).set({ status: "approved", updatedAt: new Date() }).where(and(eq(posts.id, post.id), eq(posts.status, "draft")));
  done();
}

export async function scheduleAction(form: FormData) {
  await requireDashboard();
  const { db, post, topic } = await loadPost(str(form, "id"));
  const when = parseIST(str(form, "when"));
  if (!isLive(post.channel)) return; // drafts for Instagram/LinkedIn/email are published by hand
  if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() - 60_000) {
    redirect(`/queue?error=` + encodeURIComponent("Pick a time in the future (India time)."));
  }
  if (isBlocked(checkPost({ channel: post.channel as Channel, body: post.body, sku: topic.productSku }))) return;
  await db.update(posts)
    .set({ status: "scheduled", scheduledAt: when, attempts: 0, lastError: null, updatedAt: new Date() })
    .where(and(eq(posts.id, post.id), inArray(posts.status, ["approved", "scheduled"])));
  done();
}

export async function cancelAction(form: FormData) {
  await requireDashboard();
  const db = await getDb();
  await db.update(posts).set({ status: "approved", scheduledAt: null, updatedAt: new Date() })
    .where(and(eq(posts.id, str(form, "id")), eq(posts.status, "scheduled")));
  done();
}

// Back to the page the button was on, with the problem shown there.
async function backWithError(message: string): Promise<never> {
  const ref = (await headers()).get("referer");
  const url = new URL(ref ?? "/queue", "http://x");
  url.searchParams.set("error", message);
  redirect(url.pathname + url.search);
}

export async function imageAction(form: FormData) {
  await requireDashboard();
  const { db, post, topic } = await loadPost(str(form, "id"));
  const prompt = imagePrompt({ body: post.body, sku: topic.productSku });
  let img;
  try { img = await brandImage(await generateImage(prompt)); } catch (e) { return backWithError((e as Error).message); } // the real logo, every time
  await saveImage(db, post.id, img, prompt);
  done();
}

export async function removeImageAction(form: FormData) {
  await requireDashboard();
  await removeImage(await getDb(), str(form, "id"));
  done();
}

export async function retryAction(form: FormData) {
  await requireDashboard();
  const db = await getDb();
  await db.update(posts).set({ status: "scheduled", scheduledAt: new Date(), attempts: 0, updatedAt: new Date() })
    .where(and(eq(posts.id, str(form, "id")), eq(posts.status, "failed")));
  await publishDue();
  done();
}

export async function publishNowAction() {
  await requireDashboard();
  const r = await publishDue();
  done();
  redirect(`/history?ran=${r.published}.${r.retrying}.${r.failed}`);
}
