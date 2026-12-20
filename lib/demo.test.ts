import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
process.env.TELEGRAM_BOT_TOKEN = "t";
process.env.TELEGRAM_CHAT_ID = "@t";
process.env.DISCORD_WEBHOOK_URL = "https://discord.test/hook";

const { getDb } = await import("./db.ts");
const { posts, siteEvents, subscribers, users } = await import("./schema.ts");
const { seedDemo, clearDemo, hasDemo } = await import("./demo.ts");
const { dailyFunnel, channelPerformance } = await import("./analytics.ts");
const { publishDue } = await import("./publish.ts");
const { login } = await import("./users.ts");
const { postStats } = await import("./site-store.ts");
const { eq, like } = await import("drizzle-orm");

const db = await getDb();
const now = new Date("2026-12-21T06:00:00Z");
let sent = 0;
globalThis.fetch = (async () => { sent++; return Response.json({ ok: true, result: { message_id: 1 } }); }) as typeof fetch;

// real rows that must survive clearing the demo
await db.insert(subscribers).values({ email: "real@example.com", source: "footer", confirmedAt: new Date() });
await db.insert(siteEvents).values({ name: "page_view", session: "real-1", label: "direct", createdAt: new Date("2026-11-01T06:00:00Z") });

test("demo data fills the analytics: 14 days of visits, channel results and credited posts", async () => {
  assert.equal(await hasDemo(db), false);
  await seedDemo(db, now);
  assert.equal(await hasDemo(db), true);

  const days = await dailyFunnel(db, 14, now);
  assert.equal(days.length, 14);
  assert.equal(days.at(-1)!.day, "2026-12-21");
  assert.ok(days.every((d) => d.visitors > 0), "every day has visitors");
  assert.ok(days.reduce((t, d) => t + d.carts, 0) > 0 && days.reduce((t, d) => t + d.signups, 0) > 0);
  assert.ok(days.every((d) => d.carts <= d.visitors && d.signups <= d.visitors));

  const ch = await channelPerformance(db, new Date(now.getTime() - 14 * 86400e3));
  const tg = ch.find((c) => c.channel === "telegram")!;
  assert.ok(tg.published > 0 && tg.visitors > 0, JSON.stringify(ch));
  assert.ok((await postStats(db, new Date(now.getTime() - 14 * 86400e3))).length > 0);
});

test("demo rows are marked so they can never act for real", async () => {
  const demoSubs = await db.select().from(subscribers).where(like(subscribers.email, "%@demo.example"));
  assert.ok(demoSubs.length > 0 && demoSubs.every((s) => s.confirmedAt === null), "demo subscribers are never emailed");
  const demoUsers = await db.select().from(users).where(like(users.email, "%@demo.example"));
  assert.ok(demoUsers.length > 0);
  assert.equal(await login(db, demoUsers[0].email, "anything"), null, "demo accounts can't log in");

  // even if someone presses Retry on a demo post, the publisher never sends it
  const [p] = await db.select().from(posts).where(like(posts.idempotencyKey, "demo:%")).limit(1);
  await db.update(posts).set({ status: "scheduled", scheduledAt: new Date(Date.now() - 60_000), channel: "telegram" }).where(eq(posts.id, p.id));
  await publishDue();
  assert.equal(sent, 0);
});

test("loading twice doesn't double up; removing it leaves real data alone", async () => {
  const count = async () => (await db.select().from(siteEvents).where(like(siteEvents.session, "demo-%"))).length;
  const before = await count();
  await seedDemo(db, now);
  assert.equal(await count(), before);
  await clearDemo(db);
  assert.equal(await hasDemo(db), false);
  assert.equal(await count(), 0);
  assert.equal((await db.select().from(subscribers).where(eq(subscribers.email, "real@example.com"))).length, 1);
  assert.equal((await db.select().from(siteEvents).where(eq(siteEvents.session, "real-1"))).length, 1);
});

test("days are India days and empty days are zero", async () => {
  await db.insert(siteEvents).values({ name: "page_view", session: "late-night", createdAt: new Date("2026-12-20T20:00:00Z") }); // 1:30 am IST on the 21st
  const days = await dailyFunnel(db, 3, now);
  assert.deepEqual(days.map((d) => d.day), ["2026-12-19", "2026-12-20", "2026-12-21"]);
  assert.equal(days[2].visitors, 1);
  assert.equal(days[0].visitors, 0);
});
