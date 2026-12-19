import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
const { getDb } = await import("./db.ts");
const { cleanEvent, priceCart, validEmail, recordEvent, subscribe, confirmSubscriber, placeOrder, siteStats, topWanted, postStats } = await import("./site-store.ts");
const { posts, topics } = await import("./schema.ts");

test("only known event names are kept; long fields are cut", () => {
  assert.equal(cleanEvent({ name: "drop_table", session: "s1" }), null);
  const e = cleanEvent({ name: "add_to_cart", sku: "MM-RCH-01", label: "x".repeat(500), session: "abc" })!;
  assert.equal(e.name, "add_to_cart");
  assert.equal(e.label!.length, 80);
  assert.equal(cleanEvent({ name: "add_to_cart", sku: "NOT-A-SKU", session: "abc" })!.sku, null);
});

test("cart is priced on the server from the catalogue, not from what the browser sends", () => {
  const { lines, total } = priceCart([
    { sku: "MM-RCH-01", qty: 2 }, // Rs 99 x 2
    { sku: "MM-JPF-02", qty: 1 }, // Rs 89
    { sku: "FAKE", qty: 5 }, // ignored
    { sku: "MM-RCC-05", qty: 1 }, // launches 15 Jan: not on sale yet
    { sku: "MM-BCK-03", qty: 999 }, // capped at 20
  ]);
  assert.deepEqual(lines.map((l) => [l.sku, l.qty]), [["MM-RCH-01", 2], ["MM-JPF-02", 1], ["MM-BCK-03", 20]]);
  assert.equal(total, 99 * 2 + 89 + 179 * 20);
});

test("email check", () => {
  assert.ok(validEmail("asha@example.com"));
  for (const bad of ["", "asha", "a@b", "a b@c.com", "x".repeat(250) + "@a.com"]) assert.ok(!validEmail(bad), bad);
});

test("order wishes are stored per session and counted by product", async () => {
  const db = await getDb();
  await placeOrder(db, [{ sku: "MM-JPF-02", qty: 2 }, { sku: "MM-GFT-08", qty: 1 }], "s9");
  const wanted = await topWanted(db, new Date(Date.now() - 86400e3));
  assert.equal(wanted.find((w) => w.sku === "MM-JPF-02")!.qty, 2);
  assert.equal(wanted.find((w) => w.sku === "MM-GFT-08")!.qty, 1);
});

test("events, newsletter and orders are stored; a repeat signup is not a duplicate", async () => {
  const db = await getDb();
  await recordEvent(db, cleanEvent({ name: "page_view", session: "s1" })!);
  await recordEvent(db, cleanEvent({ name: "add_to_cart", sku: "MM-RCH-01", session: "s1" })!);
  assert.equal(await subscribe(db, "Asha@Example.com ", "footer"), "new");
  assert.equal(await subscribe(db, "asha@example.com", "launch"), "pending"); // not confirmed yet: send the link again
  assert.equal(await confirmSubscriber(db, "asha@example.com"), true);
  assert.equal(await subscribe(db, "asha@example.com", "launch"), "existing");
  // an order is a demand signal only: no email, no payment
  const order = await placeOrder(db, [{ sku: "MM-RCH-01", qty: 3 }], "s1");
  assert.equal(order.total, 297);
  await assert.rejects(placeOrder(db, [{ sku: "MM-RCC-05", qty: 1 }], "s1"), /empty/);

  const s = await siteStats(db, new Date(Date.now() - 86400e3));
  assert.equal(s.events.page_view, 1);
  assert.equal(s.events.add_to_cart, 1);
  assert.equal(s.subscribers, 1);
  assert.equal(s.orders, 2); // includes the earlier test's wish
  assert.equal(s.revenue, 297 + 89 * 2 + 599);
});

test("visits from a post's link are credited to that post, with what those visitors did next", async () => {
  const db = await getDb();
  const [{ id: topicId }] = await db.insert(topics).values({ title: "Ragi vs jowar", pillar: "Millet 101" }).returning({ id: topics.id });
  const postId = crypto.randomUUID();
  await db.insert(posts).values({ id: postId, topicId, channel: "telegram", body: "b", idempotencyKey: postId });
  const ev = (name: string, session: string, label?: string) => recordEvent(db, cleanEvent({ name, session, label })!);
  await ev("page_view", "t1", `post:${postId}:telegram`);
  await ev("add_to_cart", "t1");
  await ev("subscribe", "t1", "order");
  await ev("page_view", "t2", `post:${postId}:telegram`);
  await ev("page_view", "t3", "post:not-a-real-post:telegram"); // forged ids don't show up
  await ev("add_to_cart", "x9"); // a visitor who didn't come from a post
  const rows = await postStats(db, new Date(Date.now() - 86400e3));
  assert.equal(rows.length, 1);
  assert.deepEqual({ ...rows[0] }, { postId, channel: "telegram", title: "Ragi vs jowar", visitors: 2, carts: 1, orders: 0, signups: 1 });
});
