// Email via Resend: the newsletter as a live marketing channel, plus a welcome email on signup.
// Recipients are the `subscribers` table. Every email carries its own signed one-click unsubscribe link.
import { createHmac, timingSafeEqual } from "node:crypto";
import { getDb } from "./db.ts";
import { subscribers } from "./schema.ts";

const API = "https://api.resend.com";
const BATCH = 100; // Resend's batch limit
const FROM = () => process.env.EMAIL_FROM || "Millet Mama <hello@millet.rishi-poddar.site>";
const SITE = () => (process.env.SITE_URL || "https://millet-mama-autopilot.vercel.app").replace(/\/$/, "");

export class MailError extends Error {
  permanent: boolean;
  constructor(message: string, permanent: boolean) { super(message); this.permanent = permanent; }
}

// ---------- unsubscribe links ----------
// HMAC of the email, so a link only unsubscribes the address it was sent to. Secret: UNSUBSCRIBE_SECRET, else CRON_SECRET.
const secret = () => {
  const s = process.env.UNSUBSCRIBE_SECRET || process.env.CRON_SECRET;
  if (!s) throw new MailError("UNSUBSCRIBE_SECRET or CRON_SECRET must be set to sign unsubscribe links.", true);
  return s;
};
export const unsubscribeToken = (email: string) => createHmac("sha256", secret()).update("unsub:" + email.toLowerCase()).digest("base64url");
export function verifyUnsubscribe(email: string, token: string) {
  const a = Buffer.from(unsubscribeToken(email)), b = Buffer.from(token || "");
  return a.length === b.length && timingSafeEqual(a, b);
}
const query = (email: string) => `e=${encodeURIComponent(email)}&t=${unsubscribeToken(email)}`;
export const unsubscribeUrl = (email: string) => `${SITE()}/site/unsubscribe?${query(email)}`;
const oneClickUrl = (email: string) => `${SITE()}/api/unsubscribe?${query(email)}`;

// ---------- sending ----------
const permanentStatus = (s: number) => s === 400 || s === 401 || s === 403 || s === 404 || s === 422;

async function resend(path: string, body: unknown, idempotencyKey: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new MailError("Email is not configured (RESEND_API_KEY missing).", true);
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.ok) return res.json().catch(() => ({}));
  const j = await res.json().catch(() => ({}));
  throw new MailError(`Resend error (HTTP ${res.status}: ${j.message ?? "no details"})`, permanentStatus(res.status));
}

/** Splits a post body "Subject: ...\n\nbody" into subject and text. */
export function splitEmail(body: string) {
  const m = body.match(/^Subject:\s*(.+)\r?\n\r?\n?([\s\S]*)$/);
  return m ? { subject: m[1].trim(), text: m[2].trim() } : { subject: "News from Millet Mama", text: body.trim() };
}

const footer = (email: string) =>
  `\n\n--\nYou get this because you joined the Millet Mama snack letter.\nUnsubscribe: ${unsubscribeUrl(email)}\nMillet Mama is a fictional brand created for the Pilgrim AI build challenge.`;

/**
 * Sends a newsletter post to every subscriber. Idempotency keys are per post and batch, so a retry
 * after a partial failure does not email anyone twice (Resend dedupes the same key for 24 hours).
 * Returns the external id stored on the post.
 */
export async function sendNewsletter(postId: string, body: string): Promise<string> {
  const db = await getDb();
  const list = (await db.select({ email: subscribers.email }).from(subscribers)).map((r) => r.email);
  if (!list.length) return "0 recipients";
  const { subject, text } = splitEmail(body);
  for (let i = 0; i * BATCH < list.length; i++) {
    const batch = list.slice(i * BATCH, (i + 1) * BATCH).map((email) => ({
      from: FROM(),
      to: [email],
      subject,
      text: text + footer(email),
      headers: { "List-Unsubscribe": `<${oneClickUrl(email)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }));
    await resend("/emails/batch", batch, `newsletter-${postId}-${i}`);
  }
  return `${list.length} recipients`;
}

/** Welcome email after a new signup. Best-effort: returns false instead of throwing. */
export async function sendWelcome(email: string): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  try {
    await resend("/emails", {
      from: FROM(),
      to: [email],
      subject: "Welcome to the snack letter",
      text: "Thanks for joining the Millet Mama snack letter!\n\nOnce a month we send restocks, new flavours and launch days. The Ragi Choco Cookies land on 15 January, and you will hear first." + footer(email),
      headers: { "List-Unsubscribe": `<${oneClickUrl(email)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
    }, `welcome-${email}`);
    return true;
  } catch (e) {
    console.error("welcome email failed:", (e as Error).message);
    return false;
  }
}
