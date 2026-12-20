import { connection } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { posts, topics } from "@/lib/schema";
import { CHANNELS, CHANNEL_LABEL, PILLARS, PRODUCTS, LIVE_CHANNELS } from "@/lib/brand";
import { generateAction } from "@/app/actions";
import { SubmitButton } from "@/app/client";
import { PostCard } from "@/app/ui";

export default async function CreatePage({ searchParams }: PageProps<"/create">) {
  await connection(); // always render per request: this data changes every minute
  const sp = await searchParams;
  const db = await getDb();
  const allTopics = await db.select().from(topics).orderBy(asc(topics.id));
  const topicId = Number(sp.topic) || 0;
  const topic = allTopics.find((t) => t.id === topicId);
  const topicPosts = topic ? await db.select().from(posts).where(eq(posts.topicId, topic.id)).orderBy(desc(posts.createdAt)) : [];
  const error = typeof sp.error === "string" ? sp.error : null;
  const auto = Number(sp.auto) || 0;

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h1 className="font-display text-4xl leading-tight font-extrabold text-deep">Write posts</h1>
        <p className="mt-1 max-w-prose text-muted">Pick a topic, choose where it goes, and the AI drafts a version for each channel. Every draft is checked against the brand rules before you can approve it. Millet 101 posts that pass every rule with no warnings approve themselves, and Telegram and Discord posts are scheduled for the next 10 am.</p>

        <form action={generateAction} className="card mt-6 grid gap-5 p-5 md:grid-cols-2 md:p-6 [&>*]:min-w-0">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Topic from the plan
            <select name="topicId" defaultValue={topic?.id ?? ""} className="font-normal">
              <option value="">Choose a topic...</option>
              {PILLARS.map((p) => (
                <optgroup key={p.name} label={p.name}>
                  {allTopics.filter((t) => t.pillar === p.name).map((t) => (
                    <option key={t.id} value={t.id}>{t.title}{t.status === "used" ? " (used)" : ""}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <label className="flex flex-col gap-1 text-sm font-medium">
              Or a new topic
              <input name="newTitle" placeholder="e.g. Diwali leftovers, but make it millet" className="font-normal" />
            </label>
            <label className="flex flex-col gap-1 text-sm font-medium">
              Pillar
              <select name="pillar" className="font-normal">
                {PILLARS.map((p) => <option key={p.name}>{p.name}</option>)}
              </select>
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm font-medium">
            Product to feature (optional)
            <select name="sku" defaultValue="" className="font-normal">
              <option value="">Topic default / none</option>
              {PRODUCTS.map((p) => <option key={p.sku} value={p.sku}>{p.name}, Rs {p.price}</option>)}
            </select>
          </label>

          <fieldset className="flex flex-col gap-2 text-sm">
            <legend className="mb-1 font-medium">Channels</legend>
            <div className="flex flex-wrap gap-2">
              {CHANNELS.map((c) => (
                <label key={c} className="flex min-h-11 items-center gap-2 rounded-full border-2 border-line bg-stone/60 px-3 has-[:checked]:border-bajra has-[:checked]:bg-leaf/20">
                  <input type="checkbox" name="channels" value={c} defaultChecked={LIVE_CHANNELS.includes(c)} />
                  {CHANNEL_LABEL[c]}
                </label>
              ))}
            </div>
            <p className="text-xs text-muted">Telegram, Discord and the email newsletter publish automatically. Instagram, Facebook and LinkedIn come out as copy-ready drafts.</p>
          </fieldset>

          <div className="flex items-center gap-4 md:col-span-2">
            <SubmitButton pending="Writing drafts (about 10 seconds)...">Generate drafts</SubmitButton>
            {error && <p role="alert" className="text-sm font-medium text-ragi">{error}</p>}
            {auto > 0 && <p role="status" className="text-sm font-medium text-bajra">{auto} clean Millet 101 {auto === 1 ? "post was" : "posts were"} approved automatically. Unschedule from the Queue if you want to change anything.</p>}
          </div>
        </form>
      </section>

      {topic && (
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-2xl font-extrabold text-deep">{topic.title}</h2>
            <p className="text-sm text-muted">{topic.pillar}{topic.productSku ? `, featuring ${PRODUCTS.find((p) => p.sku === topic.productSku)?.name}` : ""}</p>
          </div>
          {topicPosts.length === 0 && <p className="text-muted">No drafts for this topic yet. Choose channels above and generate.</p>}
          <div className="grid gap-5 lg:grid-cols-2">
            {topicPosts.map((p) => <PostCard key={p.id} post={p} topic={topic} />)}
          </div>
        </section>
      )}
    </div>
  );
}
