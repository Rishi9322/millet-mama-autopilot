import { connection } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { posts, publishLog, topics } from "@/lib/schema";
import { LIVE_CHANNELS, PILLARS } from "@/lib/brand";
import { daysAgo, fmtIST } from "@/lib/time";
import { retryAction } from "@/app/actions";
import { SubmitButton } from "@/app/client";
import { ChannelTag, StatusBadge } from "@/app/ui";

const telegramLink = (messageId: string | null) => {
  const chat = process.env.TELEGRAM_CHAT_ID ?? "";
  return chat.startsWith("@") && messageId ? `https://t.me/${chat.slice(1)}/${messageId}` : null;
};

export default async function HistoryPage({ searchParams }: PageProps<"/history">) {
  await connection(); // always render per request: this data changes every minute
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db.select({ post: posts, topic: topics }).from(posts)
    .innerJoin(topics, eq(posts.topicId, topics.id))
    .where(inArray(posts.status, ["published", "failed"]))
    .orderBy(desc(posts.updatedAt)).limit(100);
  const logs = await db.select({ log: publishLog, channel: posts.channel }).from(publishLog)
    .innerJoin(posts, eq(publishLog.postId, posts.id))
    .orderBy(desc(publishLog.createdAt)).limit(30);

  const weekAgo = daysAgo(7);
  const published = rows.filter((r) => r.post.status === "published");
  const thisWeek = (c: string) => published.filter((r) => r.post.channel === c && r.post.publishedAt!.getTime() > weekAgo).length;
  const attempts = await db.select({ result: publishLog.result }).from(publishLog);
  const failRate = attempts.length ? Math.round((100 * attempts.filter((a) => a.result !== "success").length) / attempts.length) : 0;
  const pillarShare = (name: string) => (published.length ? Math.round((100 * published.filter((r) => r.topic.pillar === name).length) / published.length) : 0);
  const ran = typeof sp.ran === "string" ? sp.ran.split(".").map(Number) : null;

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="font-display text-4xl leading-tight font-extrabold text-deep">What happened</h1>
        <a href="/api/export?kind=posts" download className="link mt-1 inline-block text-sm">Download all posts as CSV</a>
        {ran && (
          <p role="status" className="mt-3 rounded-xl bg-jowar px-3 py-2 text-sm font-medium">
            Publish run finished: {ran[0]} published, {ran[1]} will retry, {ran[2]} failed.
          </p>
        )}
      </div>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {LIVE_CHANNELS.map((c) => (
          <div key={c} className="card p-4">
            <ChannelTag channel={c} />
            <p className="mt-2 font-display text-4xl leading-none font-extrabold text-deep">{thisWeek(c)}</p>
            <p className="text-sm text-muted">published in the last 7 days</p>
          </div>
        ))}
        <div className="card p-4">
          <p className="text-sm font-medium">Failed attempts</p>
          <p className="mt-2 font-display text-4xl leading-none font-extrabold text-deep">{failRate}%</p>
          <p className="text-sm text-muted">of {attempts.length} publish attempts</p>
        </div>
        <div className="card p-4">
          <p className="text-sm font-medium">Pillar mix vs plan</p>
          <ul className="mt-2 flex flex-col gap-1.5 text-xs">
            {PILLARS.map((p) => (
              <li key={p.name}>
                <div className="flex justify-between"><span>{p.name}</span><span className="text-muted">{pillarShare(p.name)}% / {p.target}%</span></div>
                <div className="relative mt-0.5 h-2 rounded-full bg-stone">
                  <div className="h-2 rounded-full bg-bajra" style={{ width: `${Math.min(100, pillarShare(p.name))}%` }} />
                  <div className="absolute top-[-2px] h-2.5 w-0.5 bg-ink" style={{ left: `${p.target}%` }} title={`target ${p.target}%`} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <p className="-mt-6 max-w-prose text-sm text-muted">
        Likes, views and clicks are not shown. Telegram channels and Discord webhooks don&apos;t give engagement numbers to a free bot, and these are test channels anyway. The next step would be reading Instagram, Facebook and LinkedIn insights once those APIs are approved.
      </p>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Published and failed posts</h2>
        {rows.length === 0 && <p className="mt-2 text-muted">Nothing published yet. Scheduled posts show up here once they go out.</p>}
        <ul className="card mt-3 divide-y-2 divide-line">
          {rows.map(({ post, topic }) => {
            const link = post.channel === "telegram" ? telegramLink(post.externalId) : null;
            return (
              <li key={post.id} className="grid gap-2 p-4 md:grid-cols-[10rem_1fr_auto] md:items-start">
                <div className="flex flex-col gap-1">
                  <ChannelTag channel={post.channel} />
                  <span className="text-xs text-muted">{fmtIST(post.publishedAt ?? post.updatedAt)} IST</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{topic.title}</p>
                  <p className="line-clamp-2 text-sm text-muted">{post.body}</p>
                  {post.status === "failed" && <p className="mt-1 text-sm text-ragi">{post.lastError}</p>}
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={post.status} />
                  {link && <a href={link} target="_blank" rel="noreferrer" className="link text-sm">View</a>}
                  {post.status === "published" && !link && <span className="text-xs text-muted">id {post.externalId}</span>}
                  {post.status === "failed" && (
                    <form action={retryAction}>
                      <input type="hidden" name="id" value={post.id} />
                      <SubmitButton variant="danger" pending="Retrying...">Retry</SubmitButton>
                    </form>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2 className="font-display text-2xl font-extrabold text-deep">Publish log</h2>
        <p className="text-sm text-muted">Every attempt, successful or not.</p>
        <div className="card mt-3 overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="bg-stone text-left text-muted">
            <tr><th className="p-2 font-medium">When (IST)</th><th className="p-2 font-medium">Channel</th><th className="p-2 font-medium">Attempt</th><th className="p-2 font-medium">Result</th><th className="p-2 font-medium">Error</th></tr>
          </thead>
          <tbody className="divide-y-2 divide-line">
            {logs.map(({ log, channel }) => (
              <tr key={log.id}>
                <td className="p-2 whitespace-nowrap">{fmtIST(log.createdAt)}</td>
                <td className="p-2"><ChannelTag channel={channel} /></td>
                <td className="p-2">{log.attemptNo}</td>
                <td className={`p-2 ${log.result === "success" ? "font-semibold text-bajra" : "font-semibold text-ragi"}`}>{log.result}</td>
                <td className="p-2 text-muted">{log.error}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={5} className="p-4 text-center text-muted">No publish attempts yet.</td></tr>}
          </tbody>
        </table>
        </div>
      </section>
    </div>
  );
}
