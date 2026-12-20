import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
process.env.RESEND_API_KEY = "re_test";
process.env.CRON_SECRET = "s";
process.env.SITE_URL = "https://mm.test";
process.env.DIGEST_TO = "founder@example.com";

const { getDb } = await import("./db.ts");
const { posts, topics } = await import("./schema.ts");
const { parseIST } = await import("./time.ts");
const { buildDigest, maybeSendDigest } = await import("./digest.ts");

const db = await getDb();
type Call = { url: string; headers: Record<string, string>; body: { to: string[]; subject: string; text: string } };
let calls: Call[] = [];
let reply: () => Response = () => Response.json({ id: "x" });
globalThis.fetch = (async (url: string, init: RequestInit) => {
  calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
  return reply();
}) as typeof fetch;
beforeEach(() => { calls = []; reply = () => Response.json({ id: "x" }); });

const [{ id: topicId }] = await db.insert(topics).values({ title: "Ragi vs jowar", pillar: "Millet 101" }).returning({ id: topics.id });
const add = (over: Partial<typeof posts.$inferInsert>) => {
  const id = crypto.randomUUID();
  return db.insert(posts).values({ id, topicId, channel: "telegram", body: "b", idempotencyKey: id, ...over });
};
await add({ status: "scheduled", scheduledAt: parseIST("2026-12-21T10:00") });
await add({ status: "scheduled", scheduledAt: parseIST("2026-12-23T10:00"), channel: "discord" }); // not in the next 24 h
await add({ status: "draft" });
await add({ status: "failed", channel: "discord", lastError: "Discord webhook was deleted", updatedAt: parseIST("2026-12-21T02:00") });

test("digest lists the next 24 hours in India time, what needs the founder, and the site numbers", async () => {
  const { subject, text } = await buildDigest(db, parseIST("2026-12-21T08:00"));
  assert.equal(subject, "Millet Mama today: 1 post going out");
  assert.match(text, /^Good morning! Here is Millet Mama for Monday,? 21 December\./);
  assert.match(text, /10:00 am\s+Telegram\s+Ragi vs jowar \(Millet 101\)/);
  assert.ok(!text.includes("Discord  Ragi"), "Wednesday's post is not in today's list");
  assert.match(text, /1 draft waiting for approval/);
  assert.match(text, /Failed: Discord, Ragi vs jowar: Discord webhook was deleted/);
  assert.match(text, /Visitors: 0/);
  assert.ok(text.includes("https://mm.test/queue"));
});

test("sent once a day after 8 am India time, retried after a server error, off without DIGEST_TO", async () => {
  assert.equal(await maybeSendDigest(db, parseIST("2026-12-22T07:59")), "not yet");
  assert.equal(calls.length, 0);

  reply = () => new Response("down", { status: 503 });
  assert.equal(await maybeSendDigest(db, parseIST("2026-12-22T08:00")), "failed");
  reply = () => Response.json({ id: "x" });
  assert.equal(await maybeSendDigest(db, parseIST("2026-12-22T08:01")), "sent"); // the claim was released, so it retries
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].body.to, ["founder@example.com"]);
  assert.equal(calls[1].headers["Idempotency-Key"], "digest-2026-12-22");

  assert.equal(await maybeSendDigest(db, parseIST("2026-12-22T08:02")), "already sent");
  assert.equal(calls.length, 2);
  assert.equal(await maybeSendDigest(db, parseIST("2026-12-23T08:00")), "sent"); // the next day

  delete process.env.DIGEST_TO;
  assert.equal(await maybeSendDigest(db, parseIST("2026-12-24T09:00")), "off");
  process.env.DIGEST_TO = "founder@example.com";
});

test("overlapping cron runs send one digest", async () => {
  const r = await Promise.all([1, 2, 3].map(() => maybeSendDigest(db, parseIST("2026-12-25T08:00"))));
  assert.equal(r.filter((x) => x === "sent").length, 1);
  assert.equal(calls.length, 1);
});
