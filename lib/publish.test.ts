import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = "test-token";
process.env.TELEGRAM_CHAT_ID = "@test";
process.env.DISCORD_WEBHOOK_URL = "https://discord.test/webhook";

const { getDb } = await import("./db.ts");
const { posts, publishLog, postImages } = await import("./schema.ts");
const { publishDue } = await import("./publish.ts");
const { eq } = await import("drizzle-orm");

const db = await getDb();
const past = new Date(Date.now() - 60_000);
let sent: string[] = [];
let bodies: string[] = [];

// Fake platform: reply decides what Telegram/Discord answer.
let reply: () => Response;
const okTelegram = () => Response.json({ ok: true, result: { message_id: 42 } });
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  sent.push(String(url));
  bodies.push(init?.body instanceof FormData ? "form:" + JSON.stringify([...init.body.keys()]) + (init.body.get("caption") ?? init.body.get("payload_json") ?? "") : String(init?.body ?? ""));
  await new Promise((r) => setTimeout(r, 5)); // let concurrent runs overlap
  return reply();
}) as typeof fetch;

beforeEach(async () => {
  sent = [];
  bodies = [];
  reply = okTelegram;
  await db.delete(publishLog);
  await db.delete(postImages);
  await db.delete(posts);
});

async function addPost(over: Partial<typeof posts.$inferInsert> = {}) {
  const id = crypto.randomUUID();
  const channel = over.channel ?? "telegram";
  await db.insert(posts).values({ id, topicId: 1, channel, body: "Crunchy Ragi Chips, Rs 99. Tiffin-ready!", status: "scheduled", scheduledAt: past, idempotencyKey: `${id}:${channel}`, ...over });
  return id;
}
const get = async (id: string) => (await db.select().from(posts).where(eq(posts.id, id)))[0];

test("an email post is a live channel: sent to subscribers through Resend", async () => {
  process.env.RESEND_API_KEY = "re_test";
  process.env.CRON_SECRET = "s";
  const { subscribers } = await import("./schema.ts");
  await db.insert(subscribers).values({ email: "fan@example.com", source: "t", confirmedAt: new Date() }).onConflictDoNothing();
  reply = () => Response.json({ data: [{ id: "e1" }] });
  const id = await addPost({ channel: "email_draft", body: "Subject: Ragi Chips restock\n\nCrunchy Ragi Chips, Rs 99, back on the shelf." });
  await publishDue();
  const p = await get(id);
  assert.equal(p.status, "published", p.lastError ?? "");
  assert.equal(p.externalId, "1 recipients");
  assert.deepEqual(sent, ["https://api.resend.com/emails/batch"]);
});

test("every live post carries a link to the shop that credits this post and channel", async () => {
  process.env.SITE_URL = "https://mm.test";
  const id = await addPost();
  await publishDue();
  const text = JSON.parse(bodies[0]).text as string;
  assert.ok(text.startsWith("Crunchy Ragi Chips, Rs 99. Tiffin-ready!"));
  assert.ok(text.endsWith(`https://mm.test/site?src=telegram&p=${id}`), text);
});

test("publishes a due post and stores the platform message id", async () => {
  const id = await addPost();
  await publishDue();
  const p = await get(id);
  assert.equal(p.status, "published");
  assert.equal(p.externalId, "42");
  assert.ok(p.publishedAt);
  assert.equal(sent.length, 1);
  assert.match(sent[0], /api\.telegram\.org\/bottest-token\/sendMessage/);
});

test("never publishes twice, even when two cron runs overlap", async () => {
  await addPost();
  await Promise.all([publishDue(), publishDue(), publishDue()]);
  await publishDue();
  assert.equal(sent.length, 1);
});

test("does not publish posts that are not due yet", async () => {
  await addPost({ scheduledAt: new Date(Date.now() + 600_000) });
  await publishDue();
  assert.equal(sent.length, 0);
});

test("posts to Discord through the webhook with wait=true", async () => {
  reply = () => Response.json({ id: "999" });
  const id = await addPost({ channel: "discord" });
  await publishDue();
  assert.equal((await get(id)).externalId, "999");
  assert.match(sent[0], /discord\.test\/webhook\?wait=true/);
});

test("a platform error is retried later, then marked failed after 3 attempts", async () => {
  reply = () => Response.json({ ok: false, error_code: 502, description: "Bad Gateway" }, { status: 502 });
  const id = await addPost();
  await publishDue();
  let p = await get(id);
  assert.equal(p.status, "scheduled");
  assert.equal(p.attempts, 1);
  assert.ok(p.scheduledAt! > new Date(), "retry is pushed into the future (backoff)");

  for (let i = 0; i < 2; i++) {
    await db.update(posts).set({ scheduledAt: past }).where(eq(posts.id, id)); // jump past the backoff
    await publishDue();
  }
  p = await get(id);
  assert.equal(p.status, "failed");
  assert.equal(p.attempts, 3);
  assert.match(p.lastError!, /502/);
  const logs = await db.select().from(publishLog).where(eq(publishLog.postId, id));
  assert.deepEqual(logs.map((l) => l.attemptNo).sort(), [1, 2, 3]);
});

test("a revoked token fails at once with a clear message (no pointless retries)", async () => {
  reply = () => Response.json({ ok: false, error_code: 401, description: "Unauthorized" }, { status: 401 });
  const id = await addPost();
  await publishDue();
  const p = await get(id);
  assert.equal(p.status, "failed");
  assert.match(p.lastError!, /token/i);
});

test("a post that breaks brand rules is never sent, even if it was scheduled", async () => {
  const id = await addPost({ body: "Ragi helps with diabetes!" });
  await publishDue();
  const p = await get(id);
  assert.equal(p.status, "failed");
  assert.match(p.lastError!, /^guardrail_blocked/);
  assert.equal(sent.length, 0);
});

test("a post stuck in 'publishing' is surfaced as failed, not silently resent", async () => {
  const id = await addPost({ status: "publishing", updatedAt: new Date(Date.now() - 20 * 60_000) });
  await publishDue();
  const p = await get(id);
  assert.equal(p.status, "failed");
  assert.equal(sent.length, 0);
});

const addImage = (postId: string) => db.insert(postImages).values({ postId, mime: "image/jpeg", data: Buffer.from("jpeg").toString("base64"), prompt: "p" });

test("a Telegram post with an image goes out as one photo with the text as its caption", async () => {
  const id = await addPost();
  await addImage(id);
  await publishDue();
  assert.equal((await get(id)).status, "published");
  assert.equal(sent.length, 1);
  assert.match(sent[0], /\/sendPhoto$/);
  assert.match(bodies[0], /^form:\["chat_id","photo","caption"\]Crunchy Ragi Chips/);
});

test("a Telegram post too long for a caption goes out as the photo, then the text", async () => {
  const id = await addPost({ body: "Ragi Chips, Rs 99. " + "Crunchy and tiffin-ready. ".repeat(50) });
  await addImage(id);
  await publishDue();
  assert.equal((await get(id)).status, "published");
  assert.match(sent[0], /\/sendPhoto$/);
  assert.match(sent[1], /\/sendMessage$/);
});

test("a Discord post with an image uploads it with the message", async () => {
  reply = () => Response.json({ id: "d1" });
  const id = await addPost({ channel: "discord" });
  await addImage(id);
  await publishDue();
  assert.equal((await get(id)).externalId, "d1");
  assert.match(bodies[0], /^form:\["payload_json","files\[0\]"\]/);
  assert.match(bodies[0], /attachment:\/\/post\.jpg/);
});
