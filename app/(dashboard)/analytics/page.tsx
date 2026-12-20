import { connection } from "next/server";
import { count, desc, isNotNull } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { subscribers } from "@/lib/schema";
import { CHANNEL_LABEL, productBySku, type Channel } from "@/lib/brand";
import { postStats, siteStats, topWanted, type EventName } from "@/lib/site-store";
import { channelPerformance, dailyFunnel, type Day } from "@/lib/analytics";
import { hasDemo } from "@/lib/demo";
import { daysAgo, fmtIST } from "@/lib/time";
import { authOn } from "@/lib/auth";
import { currentUser } from "@/app/guard";
import { SubmitButton } from "@/app/client";
import { clearDemoAction, loadDemoAction } from "../team-actions";
import { DailyColumns, InlineBar, shortDay } from "../charts";

// Brand-site funnel: each step counts distinct browser sessions (first-party, no cookies).
const FUNNEL: [EventName, string][] = [
  ["page_view", "Visited the site"],
  ["film_complete", "Watched the film to the end"],
  ["add_to_cart", "Added to cart"],
  ["checkout_start", "Pressed Place order"],
  ["order_placed", "Order wish saved"],
  ["subscribe", "Joined the newsletter"],
];

const TRENDS: [string, (d: Day) => number, string][] = [
  ["Visitors", (d) => d.visitors, "visitors"],
  ["Added to cart", (d) => d.carts, "add-to-carts"],
  ["Newsletter signups", (d) => d.signups, "signups"],
];

// Show enough of an email to recognise it, not enough to copy it off a screen share.
const mask = (e: string) => e.replace(/^(.)(.*)(@.*)$/, (_, a, b, c) => a + "*".repeat(Math.min(6, b.length)) + c);
const th = "py-1 font-normal", num = "py-1.5 text-right";

export default async function AnalyticsPage() {
  await connection();
  const db = await getDb();
  const since = new Date(daysAgo(7)), since14 = new Date(daysAgo(14));
  const [s, wanted, [{ total }], [{ confirmed }], latest, fromPosts, days, channels, demo, user] = await Promise.all([
    siteStats(db, since),
    topWanted(db, since),
    db.select({ total: count() }).from(subscribers),
    db.select({ confirmed: count() }).from(subscribers).where(isNotNull(subscribers.confirmedAt)),
    db.select().from(subscribers).orderBy(desc(subscribers.createdAt)).limit(10),
    postStats(db, since),
    dailyFunnel(db, 14),
    channelPerformance(db, since14),
    hasDemo(db),
    currentUser(),
  ]);
  const founder = !authOn() || user === "founder";
  const visitors = s.visitors.page_view ?? 0;
  const pct = (n: number) => (visitors ? Math.round((100 * n) / visitors) : 0);
  const maxVisitors = Math.max(...channels.map((c) => c.visitors));

  return (
    <div className="flex flex-col gap-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl leading-tight font-extrabold text-deep">Analytics</h1>
          <p className="mt-1 text-sm text-muted">Visits, carts and signups on /site, and what each channel brought in. First-party tracking only: no cookies, no third-party scripts.</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm"><span className="text-muted">Download CSV:</span><a href="/api/export?kind=posts" download className="link">All posts with results</a><a href="/api/export?kind=daily" download className="link">Daily numbers, 30 days</a><a href="/api/export?kind=channels" download className="link">Channels, 30 days</a></p>
        </div>
        {founder && (
          <form action={demo ? clearDemoAction : loadDemoAction}>
            <SubmitButton variant="quiet" pending={demo ? "Removing..." : "Loading..."}>{demo ? "Remove demo data" : "Load demo data"}</SubmitButton>
          </form>
        )}
      </div>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Last 14 days</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-3">
          {TRENDS.map(([title, value, noun]) => <DailyColumns key={title} title={title} days={days} value={value} noun={noun} />)}
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-bajra">Show the numbers as a table</summary>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full">
              <thead><tr className="text-left text-muted"><th className={th}>Day</th><th className={`${th} text-right`}>Visitors</th><th className={`${th} text-right`}>Added to cart</th><th className={`${th} text-right`}>Order wishes</th><th className={`${th} text-right`}>Signups</th></tr></thead>
              <tbody>{days.map((d) => (
                <tr key={d.day} className="border-t border-line"><td className="py-1.5">{shortDay(d.day)}</td><td className={num}>{d.visitors}</td><td className={num}>{d.carts}</td><td className={num}>{d.orders}</td><td className={num}>{d.signups}</td></tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      </section>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Channels</h2>
        <p className="text-sm text-muted">Last 14 days. Visitors and signups count people who arrived from a post&apos;s shop link.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-muted"><th className={th}>Channel</th><th className={`${th} text-right`}>Posts sent</th><th className={`${th} text-right`}>Failed</th><th className={`${th} w-2/5 pl-6`}>Visitors</th><th className={`${th} text-right`}>Signups</th></tr></thead>
            <tbody>{channels.map((c) => (
              <tr key={c.channel} className="border-t border-line">
                <td className="py-2 pr-3 font-medium">{CHANNEL_LABEL[c.channel as Channel] ?? c.channel}</td>
                <td className="py-2 text-right">{c.published}</td>
                <td className={`py-2 text-right ${c.failed ? "font-semibold text-ragi" : ""}`}>{c.failed}</td>
                <td className="py-2 pl-6"><InlineBar value={c.visitors} max={maxVisitors} /></td>
                <td className="py-2 text-right">{c.signups}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">This week</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Visitors", visitors, "browser sessions"],
            ["Order wishes", s.orders, `worth Rs ${s.revenue.toLocaleString("en-IN")}`],
            ["New subscribers", s.subscribers, `${confirmed} confirmed, ${total - confirmed} waiting to confirm`],
            ["Add-to-cart rate", `${pct(s.visitors.add_to_cart ?? 0)}%`, "of visitors"],
          ].map(([label, value, note]) => (
            <div key={label as string} className="card p-4">
              <p className="text-sm font-medium">{label}</p>
              <p className="mt-2 font-display text-4xl leading-none font-extrabold text-deep">{value}</p>
              <p className="text-sm text-muted">{note}</p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Funnel this week</h2>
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

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Posts that brought visitors</h2>
        <p className="text-sm text-muted">Every Telegram, Discord and email post links to the shop with its own tag. Counts are browser sessions that arrived from that link.</p>
        {fromPosts.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-muted"><th className={th}>Post</th><th className={th}>Channel</th><th className={`${th} text-right`}>Visitors</th><th className={`${th} text-right`}>Added to cart</th><th className={`${th} text-right`}>Order wishes</th><th className={`${th} text-right`}>Signups</th></tr></thead>
              <tbody>{fromPosts.map((r) => (
                <tr key={r.postId} className="border-t border-line">
                  <td className="py-1.5 pr-3">{r.title}</td><td className="py-1.5 pr-3">{CHANNEL_LABEL[r.channel as Channel] ?? r.channel}</td>
                  <td className={`${num} font-medium`}>{r.visitors}</td><td className={num}>{r.carts}</td><td className={num}>{r.orders}</td><td className={num}>{r.signups}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <p className="mt-3 text-sm text-muted">No visits from post links yet. They appear here after the next post goes out.</p>}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section>
          <h2 className="font-display text-2xl font-extrabold text-deep">Most wanted</h2>
          <p className="text-sm text-muted">Units in order wishes this week. What to make more of when shipping starts.</p>
          {wanted.length ? (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-muted"><th className={th}>Product</th><th className={`${th} text-right`}>Units</th></tr></thead>
              <tbody>{wanted.map((w) => <tr key={w.sku} className="border-t border-line"><td className="py-1.5">{productBySku(w.sku)?.name ?? w.sku}</td><td className={`${num} font-medium`}>{w.qty}</td></tr>)}</tbody>
            </table>
          ) : <p className="mt-3 text-sm text-muted">No order wishes yet.</p>}
        </section>
        <section>
          <h2 className="font-display text-2xl font-extrabold text-deep">Newest subscribers</h2>
          {latest.length ? (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="text-left text-muted"><th className={th}>Email</th><th className={th}>From</th><th className={th}>Status</th><th className={`${th} text-right`}>When (IST)</th></tr></thead>
              <tbody>{latest.map((r) => <tr key={r.email} className="border-t border-line"><td className="py-1.5">{mask(r.email)}</td><td className="py-1.5">{r.source}</td><td className="py-1.5">{r.confirmedAt ? "Confirmed" : "Pending"}</td><td className={num}>{fmtIST(r.createdAt)}</td></tr>)}</tbody>
            </table>
          ) : <p className="mt-3 text-sm text-muted">No subscribers yet.</p>}
        </section>
      </div>
    </div>
  );
}
