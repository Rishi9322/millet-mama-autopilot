// CSV downloads for the dashboard: ?kind=posts | daily | channels. proxy.ts already sends logged-out
// visitors to /login; this also checks the account still exists.
import { getDb } from "@/lib/db";
import { toCsv } from "@/lib/csv";
import { CHANNEL_LABEL, type Channel } from "@/lib/brand";
import { channelPerformance, dailyFunnel, postsExport } from "@/lib/analytics";
import { daysAgo, istDay, toISTInput } from "@/lib/time";
import { requireDashboard } from "@/app/guard";

const ist = (d: Date | null) => (d ? toISTInput(d).replace("T", " ") : "");
const label = (c: string) => CHANNEL_LABEL[c as Channel] ?? c;

export async function GET(req: Request) {
  try { await requireDashboard(); } catch { return new Response("Login required", { status: 401 }); }
  const kind = new URL(req.url).searchParams.get("kind");
  const db = await getDb();
  let rows: (string | number | null)[][];
  if (kind === "posts") {
    rows = [["Post ID", "Channel", "Topic", "Pillar", "Status", "Scheduled (IST)", "Published (IST)", "Attempts", "Last error", "Visitors from link", "Added to cart", "Order wishes", "Newsletter signups", "Demo data", "Text"],
      ...(await postsExport(db)).map((p) => [p.id, label(p.channel), p.title, p.pillar, p.status, ist(p.scheduledAt), ist(p.publishedAt), p.attempts, p.lastError, p.visitors, p.carts, p.orders, p.signups, p.demo ? "yes" : "no", p.body])];
  } else if (kind === "daily") {
    rows = [["Day (IST)", "Visitors", "Added to cart", "Order wishes", "Newsletter signups"],
      ...(await dailyFunnel(db, 30)).map((d) => [d.day, d.visitors, d.carts, d.orders, d.signups])];
  } else if (kind === "channels") {
    rows = [["Channel", "Published (last 30 days)", "Failed", "Visitors from posts", "Newsletter signups"],
      ...(await channelPerformance(db, new Date(daysAgo(30)))).map((c) => [label(c.channel), c.published, c.failed, c.visitors, c.signups])];
  } else return new Response("Unknown export", { status: 400 });
  // BOM so Excel reads ₹/Hinglish text as UTF-8
  return new Response("\uFEFF" + toCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="millet-mama-${kind}-${istDay(new Date())}.csv"` },
  });
}
