// Shared password for the founder dashboard (HTTP basic auth, any username).
// Off when APP_PASSWORD is unset. The cron endpoint has its own secret, so it is excluded;
// the public brand site (/site), its images (/brand), its tracking beacon and SEO files are excluded too.
import { NextResponse, type NextRequest } from "next/server";
import { ipFrom } from "@/lib/rate-limit";
import { authorized, passwordFrom } from "@/lib/auth";

// Wrong guesses per IP; at 10 within 10 minutes the IP is locked out (even a right guess is refused)
// so the password can't be brute-forced. ponytail: per server instance, in memory.
const LOCK_AFTER = 10, WINDOW = 10 * 60_000;
const failures = new Map<string, { n: number; reset: number }>();
const locked = (ip: string) => { const f = failures.get(ip); return !!f && f.reset > Date.now() && f.n >= LOCK_AFTER; };
const fail = (ip: string) => {
  const f = failures.get(ip);
  if (!f || f.reset <= Date.now()) failures.set(ip, { n: 1, reset: Date.now() + WINDOW }); else f.n++;
  if (failures.size > 10_000) failures.clear();
};

export async function proxy(req: NextRequest) {
  if (!process.env.APP_PASSWORD) return NextResponse.next();
  const ip = ipFrom(req.headers);
  if (locked(ip)) return new NextResponse("Too many attempts. Try again later.", { status: 429 });
  const auth = req.headers.get("authorization");
  if (await authorized(auth)) return NextResponse.next();
  if (passwordFrom(auth)) fail(ip);
  return new NextResponse("Login required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Millet Mama Autopilot"' } });
}

export const config = { matcher: ["/((?!api/cron|api/track|api/unsubscribe|api/confirm|site|brand/|robots.txt|sitemap.xml|llms.txt|_next/static|_next/image|favicon.ico).*)"] };
