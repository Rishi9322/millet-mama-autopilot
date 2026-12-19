// First-party analytics for the brand site. The browser sends a tiny JSON beacon; only allow-listed
// event names are stored (see lib/site-store.ts). No cookies, no IPs stored, no third-party scripts.
// Guards: same-origin only, 1 KB body cap, 120 events / minute per IP.
import { getDb } from "@/lib/db";
import { cleanEvent, recordEvent } from "@/lib/site-store";
import { ipFrom, rateLimit } from "@/lib/rate-limit";

const allow = rateLimit({ max: 120, windowMs: 60_000 });

export async function POST(req: Request) {
  const origin = URL.parse(req.headers.get("origin") ?? ""); // null for missing or "null" origins
  if (!origin || origin.host !== req.headers.get("host")) return new Response(null, { status: 403 });
  if (!allow(ipFrom(req.headers))) return new Response(null, { status: 429 });
  const text = await req.text();
  if (text.length > 1000) return new Response(null, { status: 413 });
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const e = cleanEvent((raw ?? {}) as Record<string, unknown>);
  if (!e) return new Response(null, { status: 400 });
  await recordEvent(await getDb(), e);
  return new Response(null, { status: 204 });
}
