// Hit every minute by cron-job.org (Vercel Hobby cron only runs daily, too slow for a 10-minute schedule).
import { timingSafeEqual } from "node:crypto";
import { publishDue } from "@/lib/publish";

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
  return Response.json({ ok: true, at: new Date().toISOString(), ...summary });
}

// cron-job.org (and Vercel Cron) send GET by default. The secret header is the protection, not the method.
export const GET = POST;
