import { connection } from "next/server";
import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { posts, topics } from "@/lib/schema";
import { CHANNEL_LABEL, LIVE_CHANNELS, type Channel } from "@/lib/brand";
import { addDays, istDay, istTime, monthGrid, parseIST, weekDays } from "@/lib/time";
import { CHANNEL_COLOR } from "@/app/ui";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function CalendarPage({ searchParams }: PageProps<"/">) {
  await connection(); // always render per request: this data changes every minute
  const sp = await searchParams;
  const view = sp.view === "week" ? "week" : "month";
  const db = await getDb();
  const today = istDay(new Date());
  const anchor = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const days = view === "week" ? weekDays(anchor) : monthGrid(anchor);

  // A post sits on the day it was published, or the day it is scheduled for.
  // Raw SQL has no column type, so pass ISO strings with an explicit cast (the postgres driver rejects a bare Date here).
  const when = sql`coalesce(${posts.publishedAt}, ${posts.scheduledAt})`;
  const from = parseIST(`${days[0]}T00:00`).toISOString();
  const to = parseIST(`${addDays(days.at(-1)!, 1)}T00:00`).toISOString();
  const rows = await db.select({ post: posts, topic: topics }).from(posts)
    .innerJoin(topics, eq(posts.topicId, topics.id))
    .where(and(sql`${when} >= ${from}::timestamptz`, sql`${when} < ${to}::timestamptz`));
  const at = (p: typeof posts.$inferSelect) => (p.publishedAt ?? p.scheduledAt)!;
  const byDay = Map.groupBy(rows.sort((a, b) => at(a.post).getTime() - at(b.post).getTime()), (r) => istDay(at(r.post)));

  const month = anchor.slice(0, 7);
  const title = new Date(`${anchor}T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const step = view === "week" ? 7 : 31;
  const prev = view === "week" ? addDays(anchor, -7) : addDays(`${month}-01`, -1);
  const next = view === "week" ? addDays(anchor, step) : addDays(`${month}-28`, 7);
  const thisWeek = weekDays(today).flatMap((d) => byDay.get(d) ?? []);
  const count = (s: string) => thisWeek.filter((r) => r.post.status === s).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">{view === "week" ? `Week of ${days[0].slice(8)} ${title}` : title}</h1>
          {view === "month" || weekDays(today)[0] === days[0] ? (
            <p className="mt-2 text-muted">
              This week: {count("published")} published, {count("scheduled")} scheduled{count("failed") ? `, ` : ""}
              {count("failed") > 0 && <Link href="/history" className="font-medium text-ragi underline">{count("failed")} failed</Link>}.
            </p>
          ) : null}
        </div>
        <nav className="ml-auto flex items-center gap-2 text-sm" aria-label="Calendar navigation">
          <Link href={`/?view=${view}&d=${prev}`} className="rounded-md border border-line bg-white px-3 py-1.5 hover:bg-stone">Previous</Link>
          <Link href={`/?view=${view}`} className="rounded-md border border-line bg-white px-3 py-1.5 hover:bg-stone">Today</Link>
          <Link href={`/?view=${view}&d=${next}`} className="rounded-md border border-line bg-white px-3 py-1.5 hover:bg-stone">Next</Link>
          <span className="mx-1 h-5 w-px bg-line" />
          {(["month", "week"] as const).map((v) => (
            <Link key={v} href={`/?view=${v}&d=${anchor}`} aria-current={v === view ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 capitalize ${v === view ? "bg-ink text-white" : "border border-line bg-white hover:bg-stone"}`}>{v}</Link>
          ))}
        </nav>
      </div>

      <div className="flex flex-wrap gap-4 text-sm text-muted">
        {[...LIVE_CHANNELS, "instagram_draft" as Channel].map((c) => (
          <span key={c} className="inline-flex items-center gap-1.5"><span className={`size-2.5 rounded-full ${CHANNEL_COLOR[c]}`} />{c === "instagram_draft" ? "Drafts (by hand)" : CHANNEL_LABEL[c]}</span>
        ))}
        <span>Faded = not yet published. Red edge = failed.</span>
      </div>

      <div className="overflow-x-auto">
        <div className="grid min-w-[44rem] grid-cols-7 overflow-hidden rounded-lg border border-line bg-line gap-px">
          {WEEKDAYS.map((w) => <div key={w} className="bg-stone px-2 py-1.5 text-xs font-medium text-muted">{w}</div>)}
          {days.map((d) => {
            const items = byDay.get(d) ?? [];
            const outside = view === "month" && !d.startsWith(month);
            return (
              <div key={d} className={`flex flex-col gap-1 p-1.5 ${view === "week" ? "min-h-64" : "min-h-28"} ${d === today ? "bg-jowar" : "bg-white"} ${outside ? "opacity-45" : ""}`}>
                <span className={`text-xs ${d === today ? "font-bold" : "text-muted"}`}>{Number(d.slice(8))}</span>
                {items.map(({ post, topic }) => (
                  <Link key={post.id} href={`/create?topic=${topic.id}`} title={`${CHANNEL_LABEL[post.channel as Channel]}: ${topic.title} (${post.status})`}
                    className={`block truncate rounded px-1.5 py-0.5 text-xs text-white ${CHANNEL_COLOR[post.channel]} ${post.status === "published" ? "" : "opacity-60"} ${post.status === "failed" ? "border-l-4 border-ragi opacity-100" : ""}`}>
                    {istTime(at(post))} {topic.title}
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {rows.length === 0 && (
        <p className="text-muted">Nothing on the calendar here yet. <Link href="/create" className="font-medium text-bajra underline">Write your first posts</Link> and schedule them.</p>
      )}
    </div>
  );
}
