import { test } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
const { getDb, upToDate } = await import("./db.ts");
const { topics } = await import("./schema.ts");

test("first connection creates tables and seeds the 30 topics once", async () => {
  const db = await getDb();
  const rows = await db.select().from(topics);
  assert.equal(rows.length, 30);
  assert.equal(rows[29].title, "Why we bake instead of fry");
  assert.equal(rows[29].productSku, "MM-RCH-01");
});

test("once the schema is in place, later cold starts skip all DDL (no ALTER TABLE locks)", async () => {
  const db = await getDb();
  assert.equal(await upToDate(db), true);
  const { sql } = await import("drizzle-orm");
  await db.execute(sql`ALTER TABLE orders DISABLE ROW LEVEL SECURITY`);
  assert.equal(await upToDate(db), false); // anything missing sends setup down the full path again
  await db.execute(sql`ALTER TABLE orders ENABLE ROW LEVEL SECURITY`);
});
