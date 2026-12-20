// Brands every generated image the same way, so the identity never depends on the AI:
// the photo full-bleed, a forest-green frame, and the real Millet Mama logo in a cream badge, bottom-right.
// Rendered with Next's built-in image renderer (next/og), no extra dependency.
import fs from "node:fs";
import path from "node:path";
import { createElement as h } from "react";
import { ImageResponse } from "next/og.js"; // .js so plain Node (the tests) resolves it too
import type { PostImage } from "./image.ts";

export const SIZE = 1080; // Instagram's square size; Telegram and Discord show it as is
const FOREST = "#1f6b3a", CREAM = "#fbf1de", GOLD = "#f2b33d";

let logo: string | null = null;
const logoUrl = () => (logo ??= "data:image/png;base64," + fs.readFileSync(path.join(process.cwd(), "public/brand/logo.png")).toString("base64"));

export async function brandImage(photo: PostImage): Promise<PostImage> {
  const BADGE = 250, FRAME = 18;
  const tree = h("div", { style: { width: SIZE, height: SIZE, display: "flex", position: "relative", background: FOREST } },
    h("img", { src: `data:${photo.mime};base64,${photo.data}`, width: SIZE - 2 * FRAME, height: SIZE - 2 * FRAME,
      style: { position: "absolute", left: FRAME, top: FRAME, objectFit: "cover", borderRadius: 28 } }),
    // the logo is round-friendly: face, wordmark and tagline all sit inside its circle
    h("div", { style: { position: "absolute", right: FRAME + 26, bottom: FRAME + 26, width: BADGE, height: BADGE, display: "flex",
      borderRadius: BADGE, background: CREAM, border: `7px solid ${FOREST}`, boxShadow: `0 0 0 5px ${GOLD}`, overflow: "hidden" } },
      h("img", { src: logoUrl(), width: BADGE - 14, height: BADGE - 14, style: { objectFit: "cover" } })));
  const png = Buffer.from(await new ImageResponse(tree, { width: SIZE, height: SIZE }).arrayBuffer());
  return { mime: "image/png", data: png.toString("base64") };
}
