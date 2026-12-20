// Serves a post's image to the logged-in dashboard (proxy.ts sends everyone else to /login).
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { postImages } from "@/lib/schema";

export async function GET(_req: Request, ctx: RouteContext<"/api/image/[id]">) {
  const { id } = await ctx.params;
  const [img] = await (await getDb()).select({ mime: postImages.mime, data: postImages.data }).from(postImages).where(eq(postImages.postId, id));
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(img.data, "base64"), {
    // the URL carries ?v=<created time>, so a new image gets a new URL
    headers: { "Content-Type": img.mime, "Cache-Control": "private, max-age=31536000, immutable", "Content-Disposition": `inline; filename="millet-mama-${id.slice(0, 8)}.${img.mime === "image/png" ? "png" : "jpg"}"` },
  });
}
