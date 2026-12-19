// Brand-site data: first-party event tracking, newsletter and order requests.
// Everything the browser sends is untrusted: names are allow-listed, prices come from the catalogue.
import { sql, gte, count, sum, and, eq, isNull } from "drizzle-orm";
import { productBySku } from "./brand.ts";
import { siteEvents, subscribers, orders } from "./schema.ts";
import type { DB } from "./db.ts";

export const EVENTS = ["page_view", "cta_click", "film_complete", "add_to_cart", "cart_open", "checkout_start", "order_placed", "subscribe"] as const;
export type EventName = (typeof EVENTS)[number];
export const NOT_ON_SALE = new Set(["MM-RCC-05"]); // launches 15 Jan
const MAX_QTY = 20;

type RawEvent = { name?: unknown; sku?: unknown; label?: unknown; session?: unknown };
export type SiteEvent = { name: EventName; sku: string | null; label: string | null; session: string };

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

export function cleanEvent(e: RawEvent): SiteEvent | null {
  const name = str(e.name, 40) as EventName | null;
  const session = str(e.session, 64);
  if (!name || !EVENTS.includes(name) || !session) return null;
  const sku = str(e.sku, 20);
  return { name, sku: productBySku(sku) ? sku : null, label: str(e.label, 80), session };
}

export const validEmail = (s: string) => s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

export function priceCart(items: { sku: string; qty: number }[]) {
  const lines = items.flatMap(({ sku, qty }) => {
    const p = productBySku(sku);
    const q = Math.min(MAX_QTY, Math.floor(Number(qty)));
    return p && !NOT_ON_SALE.has(sku) && q >= 1 ? [{ sku, qty: q, price: p.price }] : [];
  });
  return { lines, total: lines.reduce((t, l) => t + l.qty * l.price, 0) };
}

export async function recordEvent(db: DB, e: SiteEvent) {
  await db.insert(siteEvents).values(e);
}

/**
 * Adds an email to the newsletter, unconfirmed until its confirm link is used (double opt-in).
 * "new" and "pending" both mean: send the confirm email. Nothing about the address leaks to the browser.
 */
export async function subscribe(db: DB, rawEmail: string, source: string): Promise<"new" | "pending" | "existing"> {
  const email = rawEmail.trim().toLowerCase();
  if (!validEmail(email)) throw new Error("invalid email");
  const rows = await db.insert(subscribers).values({ email, source: source.slice(0, 20) }).onConflictDoNothing().returning();
  if (rows.length) return "new";
  const [row] = await db.select({ confirmedAt: subscribers.confirmedAt }).from(subscribers).where(eq(subscribers.email, email));
  return row?.confirmedAt ? "existing" : "pending";
}

/** Marks an address confirmed. True only the first time. */
export async function confirmSubscriber(db: DB, email: string) {
  const rows = await db.update(subscribers).set({ confirmedAt: new Date() })
    .where(and(eq(subscribers.email, email.toLowerCase()), isNull(subscribers.confirmedAt))).returning();
  return rows.length > 0;
}

/** Stores an order wish (no email, no payment): what this session wanted and what it would have cost. */
export async function placeOrder(db: DB, items: { sku: string; qty: number }[], session: string) {
  const { lines, total } = priceCart(items);
  if (!lines.length) throw new Error("cart is empty");
  const [row] = await db.insert(orders).values({ session: session.slice(0, 64) || "unknown", items: lines, total }).returning({ id: orders.id });
  return { id: row.id, total, lines };
}

/** Units wanted per product, most wanted first. */
export async function topWanted(db: DB, since: Date) {
  const rows = await db.execute<{ sku: string; qty: number }>(sql`
    SELECT l->>'sku' AS sku, sum((l->>'qty')::int)::int AS qty
    FROM orders, jsonb_array_elements(items) AS l
    WHERE created_at >= ${since.toISOString()}::timestamptz
    GROUP BY 1 ORDER BY 2 DESC`);
  return ("rows" in rows ? rows.rows : rows) as { sku: string; qty: number }[]; // pglite vs postgres.js result shape
}

/** Funnel numbers for the dashboard. */
export async function siteStats(db: DB, since: Date) {
  const iso = since.toISOString(); // postgres.js wants strings in raw comparisons (see BUILD_LOG)
  const ev = await db.select({ name: siteEvents.name, n: count(), people: sql<number>`count(distinct ${siteEvents.session})::int` })
    .from(siteEvents).where(sql`${siteEvents.createdAt} >= ${iso}::timestamptz`).groupBy(siteEvents.name);
  const [subs] = await db.select({ n: count() }).from(subscribers).where(gte(subscribers.createdAt, sql`${iso}::timestamptz`));
  const [ord] = await db.select({ n: count(), revenue: sum(orders.total) }).from(orders).where(gte(orders.createdAt, sql`${iso}::timestamptz`));
  return {
    events: Object.fromEntries(ev.map((r) => [r.name, r.n])) as Partial<Record<EventName, number>>,
    visitors: Object.fromEntries(ev.map((r) => [r.name, r.people])) as Partial<Record<EventName, number>>,
    subscribers: subs.n,
    orders: ord.n,
    revenue: Number(ord.revenue ?? 0),
  };
}

const rowsOf = <T>(r: unknown) => ("rows" in (r as object) ? (r as { rows: T[] }).rows : r) as T[]; // pglite vs postgres.js

/**
 * Which posts brought people to the site. Every live post links to /site?src=<channel>&p=<post id>; the
 * tracker labels that visit's page_view "post:<id>:<channel>", and the visitor's later events share its
 * session. Joining posts drops forged ids.
 */
export async function postStats(db: DB, since: Date) {
  const r = await db.execute(sql`
    WITH arrivals AS (
      SELECT DISTINCT session, split_part(label, ':', 2) AS post_id FROM site_events
      WHERE name = 'page_view' AND label LIKE 'post:%' AND created_at >= ${since.toISOString()}::timestamptz)
    SELECT a.post_id AS "postId", p.channel, t.title,
      count(DISTINCT a.session)::int AS visitors,
      (count(DISTINCT e.session) FILTER (WHERE e.name = 'add_to_cart'))::int AS carts,
      (count(DISTINCT e.session) FILTER (WHERE e.name = 'order_placed'))::int AS orders,
      (count(DISTINCT e.session) FILTER (WHERE e.name = 'subscribe'))::int AS signups
    FROM arrivals a
    JOIN posts p ON p.id = a.post_id
    JOIN topics t ON t.id = p.topic_id
    LEFT JOIN site_events e ON e.session = a.session
    GROUP BY 1, 2, 3 ORDER BY visitors DESC, carts DESC LIMIT 20`);
  return rowsOf<{ postId: string; channel: string; title: string; visitors: number; carts: number; orders: number; signups: number }>(r);
}
