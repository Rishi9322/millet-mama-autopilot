import { connection } from "next/server";
import { count, desc } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { subscribers } from "@/lib/schema";
import { productBySku } from "@/lib/brand";
import { siteStats, topWanted, type EventName } from "@/lib/site-store";
import { daysAgo, fmtIST } from "@/lib/time";

// Brand-site funnel: each step counts distinct browser sessions (first-party, no cookies).
const FUNNEL: [EventName, string][] = [
  ["page_view", "Visited the site"],
  ["film_complete", "Watched the film to the end"],
  ["add_to_cart", "Added to cart"],
  ["checkout_start", "Pressed Place order"],
  ["order_placed", "Order wish saved"],
  ["subscribe", "Joined the newsletter"],
];

// Show enough of an email to recognise it, not enough to copy it off a screen share.
const mask = (e: string) => e.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + "*".repeat(Math.min(6, b.length)) + c);

export default async function InsightsPage() {
  await connection();
  const db = await getDb();
  const since = new Date(daysAgo(7));
  const [s, wanted, [{ total }], latest] = await Promise.all([
    siteStats(db, since),
    topWanted(db, since),
    db.select({ total: count() }).from(subscribers),
    db.select().from(subscribers).orderBy(desc(subscribers.createdAt)).limit(10),
  ]);
  const visitors = s.visitors.page_view ?? 0;
  const pct = (n: number) => (visitors ? Math.round((100 * n) / visitors) : 0);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="font-display text-4xl leading-tight font-extrabold text-deep">Brand site insights</h1>
        <p className="mt-1 text-sm text-muted">Last 7 days on /site. First-party tracking only: no cookies, no third-party scripts.</p>
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Visitors", visitors, "browser sessions"],
          ["Order wishes", s.orders, `worth Rs ${s.revenue.toLocaleString("en-IN")}`],
          ["New subscribers", s.subscribers, `${total} on the list in total`],
          ["Add-to-cart rate", `${pct(s.visitors.add_to_cart ?? 0)}%`, "of visitors"],
        ].map(([label, value, note]) => (
          <div key={label as string} className="card p-4">
            <p className="text-sm font-medium">{label}</p>
            <p className="mt-2 font-display text-4xl leading-none font-extrabold text-deep">{value}</p>
            <p className="text-sm text-muted">{note}</p>
          </div>
        ))}
      </section>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Funnel</h2>
        <ol className="card mt-3 flex flex-col divide-y-2 divide-line">
          {FUNNEL.map(([name, label]) => {
            const n = s.visitors[name] ?? 0;
            return (
              <li key={name} className="px-4 py-3">
                <div className="flex justify-between text-sm"><span>{label}</span><span className="font-medium">{n} <span className="text-muted">({pct(n)}%)</span></span></div>
                <div className="mt-1.5 h-2.5 rounded-full bg-stone"><div className="h-2.5 rounded-full bg-bajra" style={{ width: `${Math.min(100, pct(n))}%` }} /></div>
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="font-display text-2xl font-extrabold text-deep">Most wanted</h2>
          <p className="text-sm text-muted">Units in order wishes. What to make more of when shipping starts.</p>
          {wanted.length ? (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="py-1 font-normal">Product</th><th className="py-1 text-right font-normal">Units</th></tr></thead>
              <tbody>{wanted.map((w) => <tr key={w.sku} className="border-t border-line"><td className="py-1.5">{productBySku(w.sku)?.name ?? w.sku}</td><td className="py-1.5 text-right font-medium">{w.qty}</td></tr>)}</tbody>
            </table>
          ) : <p className="mt-3 text-sm text-muted">No order wishes yet.</p>}
        </section>
        <section>
          <h2 className="font-display text-2xl font-extrabold text-deep">Newest subscribers</h2>
          {latest.length ? (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-muted"><th className="py-1 font-normal">Email</th><th className="py-1 font-normal">From</th><th className="py-1 text-right font-normal">When (IST)</th></tr></thead>
              <tbody>{latest.map((r) => <tr key={r.email} className="border-t border-line"><td className="py-1.5">{mask(r.email)}</td><td className="py-1.5">{r.source}</td><td className="py-1.5 text-right">{fmtIST(r.createdAt)}</td></tr>)}</tbody>
            </table>
          ) : <p className="mt-3 text-sm text-muted">No subscribers yet.</p>}
        </section>
      </div>
    </div>
  );
}
