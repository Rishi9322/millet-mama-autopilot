// Optional shared password for the whole UI (HTTP basic auth, any username).
// Off when APP_PASSWORD is unset. The cron endpoint has its own secret, so it is excluded;
// the public brand site (/site) and its images (/brand) are excluded too.
import { NextResponse, type NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const password = process.env.APP_PASSWORD;
  if (!password) return NextResponse.next();
  const [scheme, encoded] = (req.headers.get("authorization") ?? "").split(" ");
  const given = scheme === "Basic" && encoded ? atob(encoded).split(":").slice(1).join(":") : "";
  if (given === password) return NextResponse.next();
  return new NextResponse("Login required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Millet Mama Autopilot"' } });
}

export const config = { matcher: ["/((?!api/cron|api/track|site|brand/|robots.txt|sitemap.xml|llms.txt|_next/static|_next/image|favicon.ico).*)"] };
