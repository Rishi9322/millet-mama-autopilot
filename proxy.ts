// Login for the founder dashboard: no valid session cookie, no dashboard. Off when APP_PASSWORD is unset.
// Excluded: the cron endpoint (its own secret), the public brand site (/site), its images (/brand), its
// tracking beacon, email links and SEO files. Password guessing is rate-limited in app/auth-actions.ts.
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE, authOn, readSession } from "@/lib/auth";

const PUBLIC = new Set(["/login", "/register"]);

export async function proxy(req: NextRequest) {
  if (!authOn()) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  const user = await readSession(req.cookies.get(COOKIE)?.value);
  if (PUBLIC.has(pathname)) return user ? NextResponse.redirect(new URL("/", req.url)) : NextResponse.next();
  if (user) return NextResponse.next();
  if (req.method !== "GET") return new NextResponse("Login required", { status: 401 });
  const login = new URL("/login", req.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = { matcher: ["/((?!api/cron|api/track|api/unsubscribe|api/confirm|site|brand/|robots.txt|sitemap.xml|llms.txt|_next/static|_next/image|favicon.ico).*)"] };
