import { connection } from "next/server";
import { asc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { getDb } from "@/lib/db";
import { posts, topics } from "@/lib/schema";
import { LIVE_CHANNELS } from "@/lib/brand";
import { PostCard } from "@/app/ui";

export default async function QueuePage({ searchParams }: PageProps<"/queue">) {
  await connection(); // always render per request: this data changes every minute
  const sp = await searchParams;
  const db = await getDb();
  const rows = await db.select({ post: posts, topic: topics }).from(posts)
    .innerJoin(topics, eq(posts.topicId, topics.id))
    .where(inArray(posts.status, ["approved", "scheduled", "publishing"]))
    .orderBy(sql`${posts.scheduledAt} asc nulls first`, asc(posts.createdAt));
  const live = rows.filter((r) => LIVE_CHANNELS.includes(r.post.channel as never));
  const drafts = rows.filter((r) => !LIVE_CHANNELS.includes(r.post.channel as never));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Queue</h1>
        <p className="mt-1 max-w-prose text-muted">Approved posts waiting for a time, and scheduled posts that will go out on their own. You can close the browser: the server publishes them on time.</p>
        {typeof sp.error === "string" && <p role="alert" className="mt-3 text-sm text-ragi">{sp.error}</p>}
      </div>
      {live.length === 0 && (
        <p className="rounded-lg border border-dashed border-line p-8 text-center text-muted">
          Nothing queued. <Link href="/create" className="font-medium text-bajra underline">Write and approve a post</Link> to schedule it.
        </p>
      )}
      <div className="flex flex-col gap-4">
        {live.map(({ post, topic }) => (
          <div key={post.id}>
            <p className="mb-1 text-sm text-muted">{topic.title}</p>
            <PostCard post={post} topic={topic} />
          </div>
        ))}
      </div>
      {drafts.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="font-display text-xl font-semibold">Approved drafts to post by hand</h2>
          {drafts.map(({ post, topic }) => (
            <div key={post.id}>
              <p className="mb-1 text-sm text-muted">{topic.title}</p>
              <PostCard post={post} topic={topic} />
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
