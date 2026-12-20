// Publishing engine. Called every minute by an external cron (POST /api/cron/publish)
// and by the "Publish due now" button. Same code path for both.
import { and, eq, lte, lt, inArray, notLike } from "drizzle-orm";
import { getDb } from "./db.ts";
import { posts, publishLog, topics } from "./schema.ts";
import { checkPost, isBlocked } from "./guardrails.ts";
import { LIVE_CHANNELS, type Channel } from "./brand.ts";
import { MailError, sendNewsletter, SITE } from "./mailer.ts";

const MAX_ATTEMPTS = 3;
const STUCK_AFTER_MS = 10 * 60_000;

class PublishError extends Error {
  permanent: boolean;
  constructor(message: string, permanent: boolean) { super(message); this.permanent = permanent; }
}

// 401/403/404 mean bad/revoked credentials or a deleted chat/webhook: retrying will not help.
// 400 is a bad request (e.g. text too long): also permanent. 429 and 5xx are worth retrying.
const permanentStatus = (s: number) => s === 400 || s === 401 || s === 403 || s === 404;

async function sendTelegram(text: string): Promise<string> {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) throw new PublishError("Telegram is not configured (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing).", true);
  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text, link_preview_options: { is_disabled: true } }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = await res.json().catch(() => ({}));
  if (res.ok && j.ok) return String(j.result.message_id);
  const why = res.status === 401 ? "Telegram bot token is invalid or revoked" : res.status === 403 ? "Bot is not allowed to post in this chat (removed as admin?)" : "Telegram error";
  throw new PublishError(`${why} (HTTP ${res.status}: ${j.description ?? "no details"})`, permanentStatus(res.status));
}

async function sendDiscord(content: string): Promise<string> {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) throw new PublishError("Discord is not configured (DISCORD_WEBHOOK_URL missing).", true);
  const res = await fetch(`${url}?wait=true`, { // wait=true makes Discord return the created message (its id)
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
    signal: AbortSignal.timeout(15_000),
  });
  const j = await res.json().catch(() => ({}));
  if (res.ok && j.id) return String(j.id);
  const why = res.status === 401 || res.status === 404 ? "Discord webhook token is invalid or the webhook was deleted" : "Discord error";
  throw new PublishError(`${why} (HTTP ${res.status}: ${j.message ?? "no details"})`, permanentStatus(res.status));
}

// Every live post links to the shop with its own id, so Analytics can credit visits, carts and signups to it.
// Added at send time (after the guardrail check); left off if it would push the post past the channel's limit.
const LIMIT: Partial<Record<Channel, number>> = { telegram: 4096, discord: 2000 };
export function withShopLink(channel: Channel, body: string, postId: string) {
  const src = channel === "email_draft" ? "email" : channel;
  const out = `${body}\n\n${SITE()}/site?src=${src}&p=${postId}`;
  return out.length <= (LIMIT[channel] ?? Infinity) ? out : body;
}

const send = (channel: Channel, body: string, postId: string) =>
  channel === "telegram" ? sendTelegram(body) : channel === "email_draft" ? sendNewsletter(postId, body) : sendDiscord(body);

export type RunSummary = { published: number; retrying: number; failed: number; skipped: number };

export async function publishDue(): Promise<RunSummary> {
  const db = await getDb();
  const now = new Date();
  const summary: RunSummary = { published: 0, retrying: 0, failed: 0, skipped: 0 };

  // A run that crashed mid-send leaves a post in 'publishing'. We can't know if it went out,
  // so we surface it for a human instead of risking a double post.
  await db.update(posts)
    .set({ status: "failed", lastError: "Stuck in publishing (server stopped mid-send). Check the channel before retrying.", updatedAt: now })
    .where(and(eq(posts.status, "publishing"), lt(posts.updatedAt, new Date(now.getTime() - STUCK_AFTER_MS))));

  const due = await db.select({ id: posts.id }).from(posts)
    .where(and(eq(posts.status, "scheduled"), lte(posts.scheduledAt, now), inArray(posts.channel, LIVE_CHANNELS),
      notLike(posts.idempotencyKey, "demo:%"))) // demo posts (lib/demo.ts) are never sent, even after a Retry
    .limit(20);

  for (const { id } of due) summary[await publishOne(id)]++;
  return summary;
}

async function publishOne(id: string): Promise<keyof RunSummary> {
  const db = await getDb();
  const now = new Date();

  // The claim: only one run can flip scheduled -> publishing. Everyone else gets 0 rows and skips.
  const [post] = await db.update(posts)
    .set({ status: "publishing", updatedAt: now })
    .where(and(eq(posts.id, id), eq(posts.status, "scheduled"), lte(posts.scheduledAt, now)))
    .returning();
  if (!post) return "skipped";

  const attempt = post.attempts + 1;
  const [topic] = await db.select().from(topics).where(eq(topics.id, post.topicId));
  const log = (result: string, error: string | null = null) =>
    db.insert(publishLog).values({ postId: id, attemptNo: attempt, result, error });

  // Re-check brand rules right before sending. Never trust that nothing changed since approval.
  const violations = checkPost({ channel: post.channel as Channel, body: post.body, sku: topic?.productSku ?? null });
  if (isBlocked(violations)) {
    const msg = "guardrail_blocked: " + violations.filter((v) => v.severity === "block").map((v) => v.message).join(" ");
    await db.update(posts).set({ status: "failed", attempts: attempt, lastError: msg, updatedAt: new Date() }).where(eq(posts.id, id));
    await log("blocked", msg);
    return "failed";
  }

  try {
    const externalId = await send(post.channel as Channel, withShopLink(post.channel as Channel, post.body, post.id), post.id);
    await db.update(posts)
      .set({ status: "published", externalId, publishedAt: new Date(), attempts: attempt, lastError: null, updatedAt: new Date() })
      .where(eq(posts.id, id));
    await log("success");
    return "published";
  } catch (e) {
    const err = e instanceof PublishError ? e
      : e instanceof MailError ? new PublishError(e.message, e.permanent)
      : new PublishError(`Network error: ${(e as Error).message}`, false);
    const giveUp = err.permanent || attempt >= MAX_ATTEMPTS;
    await db.update(posts).set({
      status: giveUp ? "failed" : "scheduled",
      // ponytail: backoff reuses scheduled_at (2, 4 min). Original time stays visible in publish_log.
      scheduledAt: giveUp ? post.scheduledAt : new Date(Date.now() + attempt * 2 * 60_000),
      attempts: attempt,
      lastError: err.message,
      updatedAt: new Date(),
    }).where(eq(posts.id, id));
    await log("error", err.message);
    return giveUp ? "failed" : "retrying";
  }
}
