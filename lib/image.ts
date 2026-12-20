// Post images from Meta's Muse Image 2 (https://dev.meta.ai/docs/muse-image). Server-side only.
// $0.01 per image, billed only for images returned. The founder still approves the image with the post.
import { and, eq, inArray } from "drizzle-orm";
import { productBySku } from "./brand.ts";
import type { DB } from "./db.ts";
import { postImages, posts } from "./schema.ts";

export const MUSE_URL = "https://api.meta.ai/v1/images/generations";
const MODEL = "muse-image-2.0";

/** A photo brief from the post: its words minus hashtags and links, the featured product, and the brand's limits. */
export function imagePrompt({ body, sku }: { body: string; sku: string | null }) {
  const words = body
    .replace(/^Subject:.*$/m, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/#\w+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 400);
  const p = productBySku(sku);
  return [
    "Square, warm, natural-light food photograph for an Indian millet snack brand's social post, shot on a wooden table or office desk in Pune.",
    p ? `Show ${p.name} (${p.facts}) as loose food in a bowl or on a plate.` : "Show millet snacks or millet grains (ragi, jowar, bajra) as loose food in bowls.",
    `The post says: "${words}"`,
    "Millet Mama house style: warm cream background tones with forest-green and saffron accents, soft natural light, simple uncluttered composition, food in focus.",
    "Keep the bottom-right corner plain and empty (the brand logo is added there afterwards).",
    "No text, no letters, no logos, no packaging or pouches, no people or hands, no medical or diet imagery.",
  ].join(" ");
}

export type PostImage = { mime: string; data: string }; // data is base64

export async function generateImage(prompt: string): Promise<PostImage> {
  const key = process.env.MUSE_API_KEY;
  if (!key) throw new Error("MUSE_API_KEY is not set. Add the Meta Model API key to the environment.");
  const res = await fetch(MUSE_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, prompt, size: "1024x1024", output_format: "jpeg", n: 1 }),
    signal: AbortSignal.timeout(90_000),
  });
  const j = await res.json().catch(() => ({}));
  const data = j.data?.[0]?.b64_json;
  if (res.ok && typeof data === "string") return { mime: "image/jpeg", data };
  const code = j.error?.code ?? "";
  if (res.status === 402 || code === "billing_not_configured") throw new Error("Muse image needs billing set up on the Meta Model API team (dev.meta.ai/billing).");
  if (code === "content_policy_violation") throw new Error("Muse refused this image under Meta's content policy. Edit the post and try again.");
  if (res.status === 401 || res.status === 403) throw new Error("The Muse API key was rejected. Check MUSE_API_KEY.");
  if (res.status === 429) throw new Error("Muse rate limit reached. Wait a minute and try again.");
  throw new Error(`Muse error ${res.status}: ${String(j.error?.message ?? "no image returned").slice(0, 200)}`);
}

// A new or removed picture changes what goes out, so the post must be approved again (same rule as a text edit).
const EDITABLE = ["draft", "approved", "scheduled", "failed"];
const backToDraft = (db: DB, postId: string) =>
  db.update(posts).set({ status: "draft", scheduledAt: null, updatedAt: new Date() })
    .where(and(eq(posts.id, postId), inArray(posts.status, ["approved", "scheduled", "failed"])));

/** Stores (or replaces) the post's image. False if the post is already out or being sent. */
export async function saveImage(db: DB, postId: string, img: PostImage, prompt: string) {
  const [post] = await db.select({ status: posts.status }).from(posts).where(eq(posts.id, postId));
  if (!post || !EDITABLE.includes(post.status)) return false;
  await db.insert(postImages).values({ postId, ...img, prompt })
    .onConflictDoUpdate({ target: postImages.postId, set: { ...img, prompt, createdAt: new Date() } });
  await backToDraft(db, postId);
  return true;
}

export async function removeImage(db: DB, postId: string) {
  const [post] = await db.select({ status: posts.status }).from(posts).where(eq(posts.id, postId));
  if (!post || !EDITABLE.includes(post.status)) return false;
  await db.delete(postImages).where(eq(postImages.postId, postId));
  await backToDraft(db, postId);
  return true;
}
