"use server";
// Newsletter signups and order requests from the brand site. Each also records its funnel event
// on the server, so the numbers stay right even when an ad blocker drops the browser beacon.
import { getDb } from "@/lib/db";
import { cleanEvent, placeOrder, recordEvent, subscribe } from "@/lib/site-store";

export type FormResult = { ok: true; message: string } | { ok: false; error: string } | null;

export async function subscribeAction(_prev: FormResult, form: FormData): Promise<FormResult> {
  if (form.get("website")) return { ok: true, message: "You are on the list." }; // honeypot: bots fill hidden fields
  const email = String(form.get("email") ?? "");
  const source = String(form.get("source") ?? "site");
  try {
    const db = await getDb();
    const r = await subscribe(db, email, source);
    const e = cleanEvent({ name: "subscribe", label: source, session: String(form.get("session") ?? "server") });
    if (e && r === "new") await recordEvent(db, e);
    return { ok: true, message: r === "new" ? "You are on the list. See you in your inbox." : "You are already on the list." };
  } catch (err) {
    return { ok: false, error: err instanceof Error && err.message === "invalid email" ? "Enter an email like name@example.com." : "Could not sign you up. Try again." };
  }
}

/** "Place order": stores the wish (no email, no payment) and answers with the thank-you + newsletter step. */
export async function orderAction(items: { sku: string; qty: number }[], session: string) {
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
