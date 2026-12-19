"use server";
// Newsletter signups and order requests from the brand site. Each also records its funnel event
// on the server, so the numbers stay right even when an ad blocker drops the browser beacon.
// Next checks the Origin of every server-action POST (CSRF); these limits stop bulk signups and order spam.
import { headers } from "next/headers";
import { after } from "next/server";
import { sendConfirm } from "@/lib/mailer";
import { getDb } from "@/lib/db";
import { cleanEvent, placeOrder, recordEvent, subscribe } from "@/lib/site-store";
import { ipFrom, rateLimit } from "@/lib/rate-limit";

const allowSignup = rateLimit({ max: 5, windowMs: 10 * 60_000 });
const allowOrder = rateLimit({ max: 10, windowMs: 10 * 60_000 });
const SLOW = "Too many tries. Wait a few minutes and try again.";

export type FormResult = { ok: true; message: string } | { ok: false; error: string } | null;

export async function subscribeAction(_prev: FormResult, form: FormData): Promise<FormResult> {
  if (form.get("website")) return { ok: true, message: "You are on the list." }; // honeypot: bots fill hidden fields
  if (!allowSignup(ipFrom(await headers()))) return { ok: false, error: SLOW };
  const email = String(form.get("email") ?? "");
  const source = String(form.get("source") ?? "site");
  try {
    const db = await getDb();
    const r = await subscribe(db, email, source);
    const e = cleanEvent({ name: "subscribe", label: source, session: String(form.get("session") ?? "server") });
    if (e && r === "new") await recordEvent(db, e);
    if (r !== "existing") after(() => sendConfirm(email.trim().toLowerCase())); // after the response: signup never waits on email
    return { ok: true, message: r === "existing" ? "You are already on the list." : "Almost there: check your inbox and tap the confirm link." };
  } catch (err) {
    return { ok: false, error: err instanceof Error && err.message === "invalid email" ? "Enter an email like name@example.com." : "Could not sign you up. Try again." };
  }
}

/** "Place order": stores the wish (no email, no payment) and answers with the thank-you + newsletter step. */
export async function orderAction(items: { sku: string; qty: number }[], session: string) {
  if (!allowOrder(ipFrom(await headers()))) return { ok: false as const, error: SLOW };
  if (!Array.isArray(items) || items.length > 20 || typeof session !== "string") return { ok: false as const, error: "Your cart is empty." };
  try {
    const db = await getDb();
    const order = await placeOrder(db, items, session);
    const e = cleanEvent({ name: "order_placed", label: `Rs ${order.total}`, session });
    if (e) await recordEvent(db, e);
    return { ok: true as const, total: order.total };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error && err.message === "cart is empty" ? "Your cart is empty." : "Something went wrong. Try again." };
  }
}
