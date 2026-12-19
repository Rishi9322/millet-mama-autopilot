// Newsletter confirm (double opt-in). POST only, from the button on /site/confirm: mail scanners open
// GET links automatically, and that must not count as the person confirming.
import { getDb } from "@/lib/db";
import { verifyConfirm } from "@/lib/mailer";
import { confirmSubscriber } from "@/lib/site-store";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const email = String(form?.get("e") ?? "").trim().toLowerCase();
  const ok = !!email && verifyConfirm(email, String(form?.get("t") ?? ""));
  if (ok) await confirmSubscriber(await getDb(), email);
  return Response.redirect(new URL(`/site/confirm?done=${ok ? 1 : 0}`, req.url), 303);
}
