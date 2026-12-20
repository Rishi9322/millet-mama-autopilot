// Hit every minute by cron-job.org (Vercel Hobby cron only runs daily, too slow for a 10-minute schedule).
import { timingSafeEqual } from "node:crypto";
import { publishDue } from "@/lib/publish";
import { getDb } from "@/lib/db";
import { maybeSendDigest } from "@/lib/digest";

function authorized(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false; // fail closed if not configured
  const given = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const a = Buffer.from(given), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const summary = await publishDue();
  // After publishing, never before it: a digest problem must not hold up a post.
  const digest = await maybeSendDigest(await getDb(), new Date()).catch(() => "failed");
  return Response.json({ ok: true, at: new Date().toISOString(), ...summary, digest });
}

// cron-job.org (and Vercel Cron) send GET by default. The secret header is the protection, not the method.
export const GET = POST;
