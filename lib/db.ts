// One DB connection per server process. Tables are created on first use (no migration tool:
// 6 small tables, CREATE IF NOT EXISTS is easier to read and explain), and only when the catalog says so.
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { sql, count } from "drizzle-orm";
import * as schema from "./schema.ts";
import { SEED_TOPICS } from "./brand.ts";

export type DB = PostgresJsDatabase<typeof schema>;
const g = globalThis as unknown as { _db?: Promise<DB> };

export function getDb(): Promise<DB> {
  g._db ??= connect().catch((e) => { g._db = undefined; throw e; });
  return g._db;
}

async function connect(): Promise<DB> {
  let db: DB;
  if (process.env.DATABASE_URL) {
    // prepare:false keeps it working behind Supabase/Neon poolers.
    // ponytail: max must cover a page's parallel queries. Past it, postgres.js pipelines queries onto busy
    // connections, and Supabase's transaction pooler then never answers (Insights hung with max 3 and 6
    // queries). Ceiling: ~10 parallel queries per request; above that, batch them or use a session pooler.
    // onnotice: hide harmless "already exists, skipping" notices from CREATE ... IF NOT EXISTS
    db = drizzle(postgres(process.env.DATABASE_URL, { prepare: false, max: 10, onnotice: () => {} }), { schema });
  } else {
    // ponytail: local-dev fallback only (Postgres compiled to WASM, in-process). Production sets DATABASE_URL.
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle: pgliteDrizzle } = await import("drizzle-orm/pglite");
    db = pgliteDrizzle(new PGlite(process.env.PGLITE_DIR || "./.pglite"), { schema }) as unknown as DB;
  }
  await setup(db);
  return db;
}

const TABLES = ["topics", "posts", "publish_log", "site_events", "subscribers", "orders", "app_state", "users", "post_images"];

// ALTER TABLE takes an exclusive lock even when it changes nothing, and queues behind any open read.
// Running it on every cold start stalled production (cron included), so check the catalog first.
export async function upToDate(db: DB) {
  const r = await db.execute(sql`SELECT
    (SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relrowsecurity
       AND relname IN (${sql.join(TABLES.map((t) => sql`${t}`), sql`, `)}))::int AS rls,
    (SELECT count(*) FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'subscribers' AND column_name = 'confirmed_at')::int AS col`);
  const [row] = ("rows" in r ? r.rows : r) as { rls: number; col: number }[]; // pglite vs postgres.js shape
  return row.rls === TABLES.length && row.col === 1;
}

async function setup(db: DB) {
  if (await upToDate(db)) return;
  await db.execute(sql`CREATE TABLE IF NOT EXISTS topics (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    pillar TEXT NOT NULL,
    product_sku TEXT,
    status TEXT NOT NULL DEFAULT 'idea',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    topic_id INTEGER NOT NULL REFERENCES topics(id),
    channel TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    scheduled_at TIMESTAMPTZ,
    published_at TIMESTAMPTZ,
    external_id TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    idempotency_key TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS posts_due ON posts (status, scheduled_at)`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS publish_log (
    id SERIAL PRIMARY KEY,
    post_id TEXT NOT NULL REFERENCES posts(id),
    attempt_no INTEGER NOT NULL,
    result TEXT NOT NULL,
    error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS site_events (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    sku TEXT,
    label TEXT,
    session TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE INDEX IF NOT EXISTS site_events_time ON site_events (created_at)`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS subscribers (
    email TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS orders (
    id SERIAL PRIMARY KEY,
    session TEXT NOT NULL,
    items JSONB NOT NULL,
    total INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS post_images (
    post_id TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
    mime TEXT NOT NULL,
    data TEXT NOT NULL,
    prompt TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  // Double opt-in. Rows from before it existed count as confirmed (the default fills them once), new rows start null.
  await db.execute(sql`ALTER TABLE subscribers ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMPTZ DEFAULT now()`);
  await db.execute(sql`ALTER TABLE subscribers ALTER COLUMN confirmed_at DROP DEFAULT`);
  // On Supabase, public tables are also reachable through its auto-generated REST API with the public key.
  // RLS with no policies shuts that door; the app connects as the table owner, which RLS does not restrict.
  for (const t of TABLES) await db.execute(sql.raw(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`));

  const [{ n }] = await db.select({ n: count() }).from(schema.topics);
  if (n === 0) {
    await db.insert(schema.topics).values(SEED_TOPICS.map((t) => ({ title: t.title, pillar: t.pillar, productSku: t.sku })));
  }
}
