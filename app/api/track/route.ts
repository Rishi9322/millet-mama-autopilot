// First-party analytics for the brand site. The browser sends a tiny JSON beacon; only allow-listed
// event names are stored (see lib/site-store.ts). No cookies, no IPs, no third-party scripts.
// ponytail: no rate limit; add a Vercel Firewall rate-limit rule on /api/track if it is ever spammed.
import { getDb } from "@/lib/db";
import { cleanEvent, recordEvent } from "@/lib/site-store";

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > 1000) return new Response(null, { status: 413 });
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const e = cleanEvent((raw ?? {}) as Record<string, unknown>);
  if (!e) return new Response(null, { status: 400 });
  await recordEvent(await getDb(), e);
  return new Response(null, { status: 204 });
}
