// Demo data so the dashboard can be shown before real traffic exists. Every demo row is marked
// (posts: idempotency key "demo:…", sessions "demo-…", emails "@demo.example") so that it can be
// removed in one go, is flagged on screen while present, and can never act for real: demo posts are
// skipped by the publisher, demo subscribers are unconfirmed (never emailed), demo accounts can't log in.
import { inArray, like } from "drizzle-orm";
import type { DB } from "./db.ts";
import { orders, posts, publishLog, siteEvents, subscribers, topics, users } from "./schema.ts";
import { PRODUCTS } from "./brand.ts";
import { NOT_ON_SALE } from "./site-store.ts";

const DAY = 86400_000;
const DOMAIN = "@demo.example";
const CHANNELS = ["telegram", "discord", "email_draft"] as const;
const ERRORS = ["Discord error (HTTP 429: You are being rate limited.)", "Network error: fetch failed"];
const FIRST = ["Asha", "Ravi", "Meera", "Kabir", "Zoya", "Arjun", "Isha", "Dev", "Tara", "Nikhil", "Pooja", "Vikram"];

// Small seeded random generator, so the demo looks the same every time it is loaded.
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export async function hasDemo(db: DB) {
  const [p] = await db.select({ id: posts.id }).from(posts).where(like(posts.idempotencyKey, "demo:%")).limit(1);
  const [e] = await db.select({ id: siteEvents.id }).from(siteEvents).where(like(siteEvents.session, "demo-%")).limit(1);
  return !!(p || e);
}

export async function clearDemo(db: DB) {
  const demoPosts = db.select({ id: posts.id }).from(posts).where(like(posts.idempotencyKey, "demo:%"));
  await db.delete(publishLog).where(inArray(publishLog.postId, demoPosts));
  await db.delete(posts).where(like(posts.idempotencyKey, "demo:%"));
  await db.delete(siteEvents).where(like(siteEvents.session, "demo-%"));
  await db.delete(orders).where(like(orders.session, "demo-%"));
  await db.delete(subscribers).where(like(subscribers.email, `%${DOMAIN}`));
  await db.delete(users).where(like(users.email, `%${DOMAIN}`));
}

/** Replaces any earlier demo data with 14 days of posts, visits, carts, order wishes and signups up to `now`. */
export async function seedDemo(db: DB, now = new Date()) {
  await clearDemo(db);
  const r = rng(7);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * DAY - r() * DAY * 0.9);
  const forSale = PRODUCTS.filter((p) => !NOT_ON_SALE.has(p.sku));

  await db.insert(users).values(["Meera Kulkarni", "Kabir Shah", "Tara Iyer"].map((name, i) => ({
    email: `${name.split(" ")[0].toLowerCase()}${DOMAIN}`, name, passwordHash: "demo$no-login", createdAt: at(13 - i * 4),
  })));

  // Published posts across the live channels, plus two failures, on the plan's own topics.
  const plan = await db.select({ id: topics.id }).from(topics).limit(30);
  const demoPosts: { id: string; channel: string; publishedAt: Date }[] = [];
  for (let d = 13; d >= 0; d--) {
    for (const channel of CHANNELS) {
      if (channel === "email_draft" ? d % 7 !== 2 : r() < 0.35) continue; // email weekly, socials most days
      const id = crypto.randomUUID(), publishedAt = at(d);
      demoPosts.push({ id, channel, publishedAt });
      await db.insert(posts).values({
        id, topicId: pick(plan).id, channel, body: "Demo post.", status: "published", publishedAt, externalId: "demo",
        attempts: 1, idempotencyKey: `demo:${id}`, createdAt: publishedAt, updatedAt: publishedAt,
      });
    }
  }
  for (const [i, error] of ERRORS.entries()) {
    const id = crypto.randomUUID(), when = at(1 + i * 5);
    await db.insert(posts).values({ id, topicId: pick(plan).id, channel: "discord", body: "Demo post.", status: "failed", lastError: error,
      attempts: 3, idempotencyKey: `demo:${id}`, createdAt: when, updatedAt: when, scheduledAt: when });
  }

  // Visitors: some arrive from a recent post's link, the rest direct or from search. Each one walks part of the funnel.
  const events: (typeof siteEvents.$inferInsert)[] = [], wishes: (typeof orders.$inferInsert)[] = [], fans: (typeof subscribers.$inferInsert)[] = [];
  let n = 0;
  for (let d = 13; d >= 0; d--) {
    const visitors = Math.round(22 + (13 - d) * 2.2 + r() * 14); // a slow climb with day-to-day noise
    for (let v = 0; v < visitors; v++) {
      const session = `demo-${++n}`, t0 = at(d).getTime(), t = (min: number) => new Date(t0 + min * 60_000);
      const recent = demoPosts.filter((p) => p.publishedAt.getTime() <= t0 && t0 - p.publishedAt.getTime() < 2 * DAY);
      const from = recent.length && r() < 0.45 ? pick(recent) : null;
      const label = from ? `post:${from.id}:${from.channel === "email_draft" ? "email" : from.channel}` : pick(["direct", "www.google.com", "www.instagram.com", "direct"]);
      events.push({ name: "page_view", session, label, createdAt: t(0) });
      if (r() < 0.42) events.push({ name: "film_complete", session, createdAt: t(1) });
      const warm = from ? 1.4 : 1; // people from our posts convert a little better
      if (r() < 0.26 * warm) {
        const sku = pick(forSale).sku;
        events.push({ name: "add_to_cart", session, sku, createdAt: t(2) }, { name: "cart_open", session, createdAt: t(3) });
        if (r() < 0.5) {
          events.push({ name: "checkout_start", session, createdAt: t(4) }, { name: "order_placed", session, label: "demo", createdAt: t(4) });
          const items = [{ sku, qty: 1 + Math.floor(r() * 3), price: PRODUCTS.find((p) => p.sku === sku)!.price }];
          wishes.push({ session, items, total: items[0].qty * items[0].price, createdAt: t(4) });
        }
      }
      if (r() < 0.09 * warm) {
        events.push({ name: "subscribe", session, label: "footer", createdAt: t(5) });
        fans.push({ email: `${pick(FIRST).toLowerCase()}.${n}${DOMAIN}`, source: pick(["footer", "order", "launch"]), createdAt: t(5) }); // unconfirmed
      }
    }
  }
  for (let i = 0; i < events.length; i += 500) await db.insert(siteEvents).values(events.slice(i, i + 500));
  if (wishes.length) await db.insert(orders).values(wishes);
  if (fans.length) await db.insert(subscribers).values(fans).onConflictDoNothing();
}
