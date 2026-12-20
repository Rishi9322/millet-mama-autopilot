import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
const { getDb } = await import("./db.ts");
const { postsExport } = await import("./analytics.ts");
const { cleanEvent, recordEvent } = await import("./site-store.ts");
const { posts, topics } = await import("./schema.ts");

test("the posts export lists every post, with what its link brought in, and marks demo rows", async () => {
  const db = await getDb();
  const [{ id: topicId }] = await db.insert(topics).values({ title: "Ragi vs jowar", pillar: "Millet 101" }).returning({ id: topics.id });
  const live = crypto.randomUUID(), draft = crypto.randomUUID();
  await db.insert(posts).values([
    { id: live, topicId, channel: "telegram", body: "b", status: "published", publishedAt: new Date(), idempotencyKey: live },
    { id: draft, topicId, channel: "facebook_draft", body: "d", idempotencyKey: `demo:${draft}` },
  ]);
  const ev = (name: string, session: string, label?: string) => recordEvent(db, cleanEvent({ name, session, label })!);
  await ev("page_view", "s1", `post:${live}:telegram`);
  await ev("add_to_cart", "s1");
  await ev("page_view", "s2", `post:${live}:telegram`);

  const rows = await postsExport(db);
  const a = rows.find((r) => r.id === live)!, b = rows.find((r) => r.id === draft)!;
  assert.deepEqual([a.title, a.pillar, a.status, a.visitors, a.carts, a.signups, a.demo], ["Ragi vs jowar", "Millet 101", "published", 2, 1, 0, false]);
  assert.deepEqual([b.visitors, b.demo], [0, true]);
});
