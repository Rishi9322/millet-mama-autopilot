// Small shared server components.
import { CHANNEL_LABEL, isLive, type Channel } from "@/lib/brand";
import { RULES, checkPost, isBlocked } from "@/lib/guardrails";
import type { Post, Topic } from "@/lib/schema";
import { fmtIST, tenMinutesFromNow, toISTInput } from "@/lib/time";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { postImages } from "@/lib/schema";
import { approveAction, cancelAction, imageAction, regenerateAction, removeImageAction, retryAction, saveBodyAction, scheduleAction } from "./actions";
import { CopyButton, SubmitButton } from "./client";

export const CHANNEL_COLOR: Record<string, string> = {
  telegram: "bg-telegram",
  discord: "bg-discord",
  instagram_draft: "bg-draft",
  facebook_draft: "bg-draft",
  linkedin_draft: "bg-draft",
  email_draft: "bg-draft",
};

export function ChannelTag({ channel }: { channel: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-medium">
      <span className={`size-2.5 rounded-full ${CHANNEL_COLOR[channel]}`} aria-hidden />
      {CHANNEL_LABEL[channel as Channel] ?? channel}
    </span>
  );
}

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-stone text-muted ring-1 ring-line",
  approved: "bg-jowar text-ink",
  scheduled: "bg-leaf/30 text-deep",
  publishing: "bg-leaf/30 text-deep",
  published: "bg-bajra text-white",
  failed: "bg-ragi text-white",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[status] ?? ""}`}>{status}</span>;
}

export async function PostCard({ post, topic }: { post: Post; topic: Topic }) {
  const channel = post.channel as Channel;
  const violations = checkPost({ channel, body: post.body, sku: topic.productSku });
  const blocked = isBlocked(violations);
  const live = isLive(channel);
  const editable = ["draft", "approved", "scheduled", "failed"].includes(post.status);
  const defaultWhen = toISTInput(post.scheduledAt ?? tenMinutesFromNow());
  const [image] = await (await getDb()).select({ at: postImages.createdAt }).from(postImages).where(eq(postImages.postId, post.id));

  return (
    <article className="card flex flex-col gap-4 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <ChannelTag channel={channel} />
        <StatusBadge status={post.status} />
        {post.scheduledAt && post.status !== "published" && <span className="text-sm text-muted">for {fmtIST(post.scheduledAt)} IST</span>}
        {!live && <span className="ml-auto text-sm text-muted">Draft: copy it and post by hand</span>}
      </div>

      {editable ? (
        <form action={saveBodyAction} className="flex flex-col gap-2">
          <input type="hidden" name="id" value={post.id} />
          <textarea name="body" defaultValue={post.body} rows={Math.min(14, post.body.split("\n").length + 4)} className="w-full font-sans text-[15px] leading-relaxed" aria-label="Post text" />
          <div className="flex gap-2">
            <SubmitButton variant="quiet" pending="Saving...">Save edit</SubmitButton>
            <CopyButton text={post.body} />
          </div>
          {post.status !== "draft" && <p className="text-xs text-muted">Saving an edit moves the post back to draft so it is checked and approved again.</p>}
        </form>
      ) : (
        <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{post.body}</p>
      )}

      {post.channel !== "email_draft" && <PostImage post={post} at={image?.at ?? null} editable={editable} />}

      <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {RULES.map((r) => {
          const hit = violations.filter((v) => v.rule === r.id);
          const state = hit.some((v) => v.severity === "block") ? "fail" : hit.length ? "warn" : "pass";
          return (
            <li key={r.id} className={state === "fail" ? "text-ragi" : state === "warn" ? "text-saffron-ink" : "text-muted"}>
              <span aria-hidden>{state === "pass" ? "✓" : state === "warn" ? "!" : "✗"}</span> {r.label}
              <span className="sr-only">: {state}</span>
              {hit.map((v, i) => <span key={i} className="block pl-4 text-xs">{v.message}</span>)}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-end gap-3 border-t-2 border-dashed border-line pt-4">
        {post.status === "draft" && blocked && (
          <>
            <form action={regenerateAction}>
              <input type="hidden" name="id" value={post.id} />
              <SubmitButton pending="Rewriting...">Regenerate with fix</SubmitButton>
            </form>
            <p className="text-sm font-medium text-ragi">Can&apos;t be approved until every rule passes. Regenerate, or edit the text yourself.</p>
          </>
        )}
        {post.status === "draft" && !blocked && (
          <form action={approveAction}>
            <input type="hidden" name="id" value={post.id} />
            <SubmitButton>Approve</SubmitButton>
          </form>
        )}
        {live && (post.status === "approved" || post.status === "scheduled") && !blocked && (
          <form action={scheduleAction} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={post.id} />
            <label className="flex flex-col text-xs text-muted">
              Publish at (India time)
              <input type="datetime-local" name="when" defaultValue={defaultWhen} required className="text-sm text-ink" />
            </label>
            <SubmitButton>{post.status === "scheduled" ? "Reschedule" : "Schedule"}</SubmitButton>
          </form>
        )}
        {post.status === "scheduled" && (
          <form action={cancelAction}>
            <input type="hidden" name="id" value={post.id} />
            <SubmitButton variant="quiet">Unschedule</SubmitButton>
          </form>
        )}
        {post.status === "failed" && (
          <form action={retryAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={post.id} />
            <span className="text-sm text-ragi">{post.lastError}</span>
            <SubmitButton variant="danger" pending="Retrying...">Retry now</SubmitButton>
          </form>
        )}
        {post.status === "published" && (
          <span className="text-sm text-muted">Published {fmtIST(post.publishedAt)} IST, message id {post.externalId}</span>
        )}
      </div>
    </article>
  );
}

// The post's picture (Muse Image 2). Email stays text-only, so it has none.
function PostImage({ post, at, editable }: { post: Post; at: Date | null; editable: boolean }) {
  const src = at ? `/api/image/${post.id}?v=${at.getTime()}` : null;
  if (!src && !editable) return null;
  return (
    <div className="flex flex-wrap items-end gap-3">
      {src && (
        // eslint-disable-next-line @next/next/no-img-element -- private, session-only image route; next/image would cache it publicly
        <img src={src} alt={`AI image for this ${CHANNEL_LABEL[post.channel as Channel] ?? post.channel} post`} width={512} height={512} className="aspect-square w-full max-w-64 rounded-2xl border-2 border-line object-cover" />
      )}
      {editable && (
        <div className="flex flex-col items-start gap-2">
          <form action={imageAction}>
            <input type="hidden" name="id" value={post.id} />
            <SubmitButton variant="quiet" pending="Making the image (about 20 seconds)...">{src ? "New image" : "Make an image"}</SubmitButton>
          </form>
          {src && (
            <>
              <a href={src} download className="link text-sm">Download image</a>
              <form action={removeImageAction}>
                <input type="hidden" name="id" value={post.id} />
                <SubmitButton variant="quiet" pending="Removing...">Remove image</SubmitButton>
              </form>
            </>
          )}
          <p className="max-w-56 text-xs text-muted">AI photo by Muse with the Millet Mama logo added. A new or removed image needs approving again.</p>
        </div>
      )}
    </div>
  );
}
