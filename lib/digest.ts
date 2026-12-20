// The founder's morning email: what goes out in the next 24 hours (auto-approved posts included), what
// needs her, and the brand site's last 24 hours. Sent by the every-minute cron, once a day after 8 am IST,
// to DIGEST_TO. Not set = off.
import { and, count, eq, gte, lt, sql } from "drizzle-orm";
import type { DB } from "./db.ts";
import { posts, topics } from "./schema.ts";
import { CHANNEL_LABEL, type Channel } from "./brand.ts";
import { siteStats } from "./site-store.ts";
import { istDay, istTime, toISTInput } from "./time.ts";
import { MailError, SITE, sendEmail } from "./mailer.ts";

const DAY = 86400_000;
const SEND_HOUR = "08"; // India time

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export async function buildDigest(db: DB, now: Date) {
  const until = new Date(now.getTime() + DAY), since = new Date(now.getTime() - DAY);
  const label = (c: string) => CHANNEL_LABEL[c as Channel] ?? c;
  const [upcoming, failed, [{ drafts }], s] = await Promise.all([
    db.select({ at: posts.scheduledAt, channel: posts.channel, title: topics.title, pillar: topics.pillar })
      .from(posts).innerJoin(topics, eq(posts.topicId, topics.id))
      .where(and(eq(posts.status, "scheduled"), gte(posts.scheduledAt, now), lt(posts.scheduledAt, until))).orderBy(posts.scheduledAt),
    db.select({ channel: posts.channel, title: topics.title, error: posts.lastError })
      .from(posts).innerJoin(topics, eq(posts.topicId, topics.id))
      .where(and(eq(posts.status, "failed"), gte(posts.updatedAt, since))),
    db.select({ drafts: count() }).from(posts).where(eq(posts.status, "draft")),
    siteStats(db, since),
  ]);

  const going = upcoming.length
    ? upcoming.map((p) => `- ${istTime(p.at!)}  ${label(p.channel)}  ${p.title} (${p.pillar})`).join("\n")
    : "- Nothing scheduled. Pick a topic on the Create page.";
  const needs = [
    ...(drafts ? [`- ${plural(drafts, "draft")} waiting for approval`] : []),
    ...failed.map((f) => `- Failed: ${label(f.channel)}, ${f.title}: ${f.error ?? "no details"}`),
  ];
  const v = s.visitors;
  const text = [
    `Good morning! Here is Millet Mama for ${now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "long" })}.`,
    "", `GOING OUT IN THE NEXT 24 HOURS (${upcoming.length})`, going,
    "Clean Millet 101 posts are approved automatically. Unschedule anything you want to change.",
    "", "NEEDS YOU", needs.length ? needs.join("\n") : "- Nothing. All clear.",
    "", "THE SITE, LAST 24 HOURS",
    `Visitors: ${v.page_view ?? 0}. Added to cart: ${v.add_to_cart ?? 0}. Order wishes: ${s.orders} (Rs ${s.revenue}). New subscribers: ${s.subscribers}.`,
    "", `Queue: ${SITE()}/queue`, `Analytics: ${SITE()}/analytics`,
  ].join("\n");
  return { subject: `Millet Mama today: ${plural(upcoming.length, "post")} going out`, text };
}

const rowsOf = (r: unknown) => ("rows" in (r as object) ? (r as { rows: unknown[] }).rows : r) as unknown[]; // pglite vs postgres.js

export async function maybeSendDigest(db: DB, now: Date): Promise<"off" | "not yet" | "already sent" | "sent" | "failed"> {
  const to = process.env.DIGEST_TO;
  if (!to || !process.env.RESEND_API_KEY) return "off";
  if (toISTInput(now).slice(11, 13) < SEND_HOUR) return "not yet";
  const day = istDay(now);
  // The claim: only the first run of the day flips the stored day. Overlapping cron runs get 0 rows.
  const claimed = rowsOf(await db.execute(sql`
    INSERT INTO app_state (key, value) VALUES ('digest', ${day})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value WHERE app_state.value <> EXCLUDED.value
    RETURNING key`)).length;
  if (!claimed) return "already sent";
  try {
    const { subject, text } = await buildDigest(db, now);
    await sendEmail(to, subject, text, `digest-${day}`);
    return "sent";
  } catch (e) {
    // A temporary failure gives the claim back so the next minute retries; a permanent one (bad key) waits for tomorrow.
    if (!(e instanceof MailError && e.permanent)) await db.execute(sql`UPDATE app_state SET value = 'retry' WHERE key = 'digest' AND value = ${day}`);
    console.error("digest failed:", (e as Error).message);
    return "failed";
  }
}
