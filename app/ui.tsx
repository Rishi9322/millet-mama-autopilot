// Small shared server components.
import { CHANNEL_LABEL, isLive, type Channel } from "@/lib/brand";
import { RULES, checkPost, isBlocked } from "@/lib/guardrails";
import type { Post, Topic } from "@/lib/schema";
import { fmtIST, toISTInput } from "@/lib/time";
import { approveAction, cancelAction, regenerateAction, retryAction, saveBodyAction, scheduleAction } from "./actions";
import { CopyButton, SubmitButton } from "./client";

export const CHANNEL_COLOR: Record<string, string> = {
  telegram: "bg-telegram",
  discord: "bg-discord",
  instagram_draft: "bg-draft",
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
  draft: "bg-stone text-muted",
  approved: "bg-jowar text-ink",
  scheduled: "bg-bajra/15 text-bajra",
  publishing: "bg-bajra/15 text-bajra",
  published: "bg-bajra text-white",
  failed: "bg-ragi text-white",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[status] ?? ""}`}>{status}</span>;
}

export function PostCard({ post, topic }: { post: Post; topic: Topic }) {
  const channel = post.channel as Channel;
  const violations = checkPost({ channel, body: post.body, sku: topic.productSku });
  const blocked = isBlocked(violations);
  const live = isLive(channel);
  const editable = post.status === "draft" || post.status === "approved" || post.status === "scheduled";
  const defaultWhen = toISTInput(post.scheduledAt ?? new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 10 * 60_000));

  return (
    <article className="flex flex-col gap-4 rounded-lg border border-line bg-white p-5">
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

      <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
        {RULES.map((r) => {
          const hit = violations.filter((v) => v.rule === r.id);
          const state = hit.some((v) => v.severity === "block") ? "fail" : hit.length ? "warn" : "pass";
          return (
            <li key={r.id} className={state === "fail" ? "text-ragi" : state === "warn" ? "text-amber-700" : "text-muted"}>
              <span aria-hidden>{state === "pass" ? "✓" : state === "warn" ? "!" : "✗"}</span> {r.label}
              <span className="sr-only">: {state}</span>
              {hit.map((v, i) => <span key={i} className="block pl-4 text-xs">{v.message}</span>)}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-end gap-3 border-t border-line pt-4">
        {post.status === "draft" && blocked && (
          <>
            <form action={regenerateAction}>
              <input type="hidden" name="id" value={post.id} />
              <SubmitButton pending="Rewriting...">Regenerate with fix</SubmitButton>
            </form>
            <p className="text-sm text-ragi">Can&apos;t be approved until every rule passes. Regenerate, or edit the text yourself.</p>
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
