// Unsubscribe. POST only: mail apps send RFC 8058 one-click POSTs here (List-Unsubscribe-Post), and the
// confirm button on /site/unsubscribe posts here too. GET never unsubscribes, because mail scanners
// open links automatically. The signed token means a link only removes the address it was sent to.
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { subscribers } from "@/lib/schema";
import { verifyUnsubscribe } from "@/lib/mailer";

export async function POST(req: Request) {
  const url = new URL(req.url);
  const form = await req.formData().catch(() => null);
  const email = String(form?.get("e") ?? url.searchParams.get("e") ?? "").trim().toLowerCase();
  const token = String(form?.get("t") ?? url.searchParams.get("t") ?? "");
  const ok = !!email && verifyUnsubscribe(email, token);
  if (ok) await (await getDb()).delete(subscribers).where(eq(subscribers.email, email));
  // a form post (button) goes back to the page; a one-click POST from a mail app just needs a 2xx
  if (form?.get("from") === "page") return Response.redirect(new URL(`/site/unsubscribe?done=${ok ? 1 : 0}`, url), 303);
  return new Response(ok ? "Unsubscribed" : "Invalid link", { status: ok ? 200 : 400 });
}
