// Trends for the Analytics page. Counts are distinct browser sessions (first-party, no cookies),
// bucketed by India day.
import { sql } from "drizzle-orm";
import type { DB } from "./db.ts";
import { LIVE_CHANNELS } from "./brand.ts";
import { addDays, istDay } from "./time.ts";

const rowsOf = <T>(r: unknown) => ("rows" in (r as object) ? (r as { rows: T[] }).rows : r) as T[]; // pglite vs postgres.js
// India day of a timestamptz, without relying on the server's time-zone database (+05:30, no DST).
const IST_DAY = sql.raw(`to_char((created_at AT TIME ZONE 'UTC') + interval '330 minutes', 'YYYY-MM-DD')`);

export type Day = { day: string; visitors: number; carts: number; orders: number; signups: number };

/** The last `days` India days up to and including today, oldest first, zero-filled. */
export async function dailyFunnel(db: DB, days: number, now = new Date()): Promise<Day[]> {
  const last = istDay(now), first = addDays(last, -(days - 1));
  const since = new Date(`${first}T00:00:00+05:30`).toISOString();
  const rows = rowsOf<Day>(await db.execute(sql`
    SELECT ${IST_DAY} AS day,
      (count(DISTINCT session) FILTER (WHERE name = 'page_view'))::int AS visitors,
      (count(DISTINCT session) FILTER (WHERE name = 'add_to_cart'))::int AS carts,
      (count(DISTINCT session) FILTER (WHERE name = 'order_placed'))::int AS orders,
      (count(DISTINCT session) FILTER (WHERE name = 'subscribe'))::int AS signups
    FROM site_events WHERE created_at >= ${since}::timestamptz GROUP BY 1`));
  const byDay = new Map(rows.map((r) => [r.day, r]));
  return Array.from({ length: days }, (_, i) => {
    const day = addDays(first, i);
    return byDay.get(day) ?? { day, visitors: 0, carts: 0, orders: 0, signups: 0 };
  });
}

export type ChannelRow = { channel: string; published: number; failed: number; visitors: number; signups: number };

/** Per live channel: posts published and failed, and the visitors and signups its post links brought. */
export async function channelPerformance(db: DB, since: Date): Promise<ChannelRow[]> {
  const iso = since.toISOString();
  const sent = rowsOf<{ channel: string; published: number; failed: number }>(await db.execute(sql`
    SELECT channel,
      (count(*) FILTER (WHERE status = 'published' AND published_at >= ${iso}::timestamptz))::int AS published,
      (count(*) FILTER (WHERE status = 'failed' AND updated_at >= ${iso}::timestamptz))::int AS failed
    FROM posts GROUP BY channel`));
  const reach = rowsOf<{ channel: string; visitors: number; signups: number }>(await db.execute(sql`
    WITH arrivals AS (
      SELECT DISTINCT session, split_part(label, ':', 2) AS post_id FROM site_events
      WHERE name = 'page_view' AND label LIKE 'post:%' AND created_at >= ${iso}::timestamptz)
    SELECT p.channel, count(DISTINCT a.session)::int AS visitors,
      (count(DISTINCT e.session) FILTER (WHERE e.name = 'subscribe'))::int AS signups
    FROM arrivals a JOIN posts p ON p.id = a.post_id
    LEFT JOIN site_events e ON e.session = a.session
    GROUP BY p.channel`));
  return LIVE_CHANNELS.map((channel) => ({
    channel,
    published: sent.find((r) => r.channel === channel)?.published ?? 0,
    failed: sent.find((r) => r.channel === channel)?.failed ?? 0,
    visitors: reach.find((r) => r.channel === channel)?.visitors ?? 0,
    signups: reach.find((r) => r.channel === channel)?.signups ?? 0,
  }));
}

export type ExportPost = {
  id: string; channel: string; title: string; pillar: string; status: string; scheduledAt: Date | null; publishedAt: Date | null;
  attempts: number; lastError: string | null; body: string; visitors: number; carts: number; orders: number; signups: number; demo: boolean;
};

/** Every post, newest first, with what visitors from its link did (all time). For the CSV export. */
export async function postsExport(db: DB): Promise<ExportPost[]> {
  const rows = rowsOf<ExportPost & { scheduledAt: string | Date | null; publishedAt: string | Date | null }>(await db.execute(sql`
    WITH arrivals AS (
      SELECT DISTINCT session, split_part(label, ':', 2) AS post_id FROM site_events WHERE name = 'page_view' AND label LIKE 'post:%'),
    reach AS (
      SELECT a.post_id, count(DISTINCT a.session)::int AS visitors,
        (count(DISTINCT e.session) FILTER (WHERE e.name = 'add_to_cart'))::int AS carts,
        (count(DISTINCT e.session) FILTER (WHERE e.name = 'order_placed'))::int AS orders,
        (count(DISTINCT e.session) FILTER (WHERE e.name = 'subscribe'))::int AS signups
      FROM arrivals a LEFT JOIN site_events e ON e.session = a.session GROUP BY 1)
    SELECT p.id, p.channel, t.title, t.pillar, p.status, p.scheduled_at AS "scheduledAt", p.published_at AS "publishedAt",
      p.attempts, p.last_error AS "lastError", p.body,
      coalesce(r.visitors, 0)::int AS visitors, coalesce(r.carts, 0)::int AS carts,
      coalesce(r.orders, 0)::int AS orders, coalesce(r.signups, 0)::int AS signups,
      (p.idempotency_key LIKE 'demo:%') AS demo
    FROM posts p JOIN topics t ON t.id = p.topic_id LEFT JOIN reach r ON r.post_id = p.id
    ORDER BY coalesce(p.published_at, p.scheduled_at, p.created_at) DESC`));
  const d = (v: string | Date | null) => (v == null ? null : new Date(v));
  return rows.map((r) => ({ ...r, scheduledAt: d(r.scheduledAt), publishedAt: d(r.publishedAt) }));
}
