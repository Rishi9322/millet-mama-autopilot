// Deterministic brand-rule checker. Runs after generation, on every edit, and again
// right before publishing. The AI is never trusted to follow these rules on its own.
import { PRODUCTS, productBySku, type Channel } from "./brand.ts";

export type Violation = { rule: string; severity: "block" | "warn"; message: string };

// Shown as a pass/fail checklist on every post card.
export const RULES: { id: string; label: string }[] = [
  { id: "health_claim", label: "No health or medical claims" },
  { id: "sugar_free", label: '"Sugar-free" only where true' },
  { id: "banned_word", label: "No avoided words (guilt-free, superfood...)" },
  { id: "too_many_emojis", label: "Max 2 emojis" },
  { id: "too_many_hashtags", label: "Max 5 hashtags" },
  { id: "all_caps", label: "No ALL CAPS shouting" },
  { id: "competitor", label: "No other brands named" },
  { id: "customer_content", label: "No customer names or reviews" },
  { id: "baked_claim", label: '"Baked not fried" only for baked products' },
  { id: "format", label: "Fits the channel format" },
];

const HEALTH = [
  /\bcur(e|es|ed|ing)\b/i,
  /\bprevent(s|ed|ing|ion)?\b/i,
  /\btreat(ing|ment|ments)\b/i,
  /\b(to|can|will|may|could|helps?)\s+treat\b/i, // verb "treat"; "a tasty treat" stays allowed
  /\bhelps?\s+(with|fight|manage|control|reduce|lower)\b/i,
  /\b(diabetes|diabetic|pcos|pcod|cholesterol|thyroid|insulin)\b/i,
  /\bblood\s+(sugar|pressure)\b/i,
  /\bweight[\s-]?loss\b|\b(lose|losing|lost)\s+weight\b|\b(fat\s+loss|burn(s|ing)?\s+fat)\b/i,
];
const SUGAR_FREE = /\bsugar[\s-]?free\b|\b(zero|no)\s+sugar\b/i;
const BANNED = /\bguilt[\s-]?free\b|\bsuper[\s-]?foods?\b|\bmiracle\w*|\bdetox\w*|\bclean[\s-]eating\b/i;
const COMPETITORS = /\b(haldiram'?s?|bikano|britannia|parle|kurkure|lay['’]s|bingo|too yumm|yoga ?bar|ritebite|slurrp ?farm|true elements|soulfull|saffola|quaker|kellogg'?s?|nestl[eé]|cadbury|oreo|sunfeast|pringles|doritos|balaji|open secret|the whole truth)\b/i;
const CUSTOMER = [
  /\btestimonials?\b/i,
  /\breview(s|ed)?\b/i,
  /\b[1-5](\.\d)?\s?(\/\s?5|stars?)\b/i,
  /["“][^"”]{3,}["”]\s*[-–—]\s*[A-Z][a-z]+/, // "quote" - Name
];
const BAKED_CLAIM = /\bbaked,?\s+(and\s+)?not\s+fried\b/i;
const CAPS_OK = new Set(["AM", "PM", "IST", "UPI", "COD", "GST", "MRP", "INR", "SKU", "FAQ", "OK", "DM"]);

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const hashtags = (s: string) => s.match(/(^|\s)#[\p{L}\p{N}_]+/gu)?.length ?? 0;
const emojis = (s: string) => s.match(/\p{Extended_Pictographic}/gu)?.length ?? 0;

function shouting(body: string): string | null {
  let run: string[] = [];
  for (const raw of words(body)) {
    const w = raw.replace(/[^\p{L}]/gu, "");
    const caps = /^[A-Z]{2,}$/.test(w) && !CAPS_OK.has(w);
    if (!caps) { run = []; continue; }
    run.push(w);
    if (run.length >= 2 || w.length >= 5) return run.join(" ");
  }
  return null;
}

function formatProblems(channel: Channel, body: string): string[] {
  const n = words(body).length;
  const p: string[] = [];
  if (channel === "telegram" && body.length > 4096) p.push(`Telegram allows 4096 characters, this is ${body.length}.`);
  if (channel === "discord" && body.length > 2000) p.push(`Discord allows 2000 characters, this is ${body.length}.`);
  if (channel === "instagram_draft") {
    if (n >= 150) p.push(`Instagram caption must be under 150 words, this is ${n}.`);
    if (hashtags(body) < 3) p.push("Instagram caption needs 3-5 hashtags.");
  }
  if (channel === "facebook_draft" && hashtags(body) > 3) p.push("Facebook post allows at most 3 hashtags.");
  if (channel === "linkedin_draft" && (n < 120 || n > 250)) p.push(`LinkedIn post must be 120-250 words, this is ${n}.`);
  if (channel === "email_draft") {
    const subject = body.match(/^Subject:\s*(.+)$/m)?.[1]?.trim();
    if (!subject) p.push('Email must start with a "Subject: ..." line.');
    else if (subject.length >= 50) p.push(`Email subject must be under 50 characters, this is ${subject.length}.`);
  }
  return p;
}

export function checkPost({ channel, body, sku }: { channel: Channel; body: string; sku: string | null }): Violation[] {
  const v: Violation[] = [];
  const block = (rule: string, message: string) => v.push({ rule, severity: "block", message });
  const linked = productBySku(sku);
  const named = PRODUCTS.filter((p) => body.toLowerCase().includes(p.name.toLowerCase()));

  const health = HEALTH.map((r) => body.match(r)?.[0]).filter(Boolean);
  if (health.length) block("health_claim", `Health or medical claim: "${health.join('", "')}". Never claim a snack cures, prevents or helps with a condition.`);

  const sugar = body.match(SUGAR_FREE)?.[0];
  if (sugar) {
    const sweetened = [linked, ...named].some((p) => p && p.sweetener !== "none") || /\b(jaggery|cane sugar)\b/i.test(body);
    if (sweetened) block("sugar_free", `"${sugar}" used for a product sweetened with jaggery or cane sugar.`);
    else v.push({ rule: "sugar_free", severity: "warn", message: `"${sugar}" needs a human check: is this product really unsweetened?` });
  }

  const banned = body.match(BANNED)?.[0];
  if (banned) block("banned_word", `Avoided word: "${banned}".`);

  const e = emojis(body);
  if (e > 2) block("too_many_emojis", `${e} emojis, max is 2.`);
  const h = hashtags(body);
  if (h > 5) block("too_many_hashtags", `${h} hashtags, max is 5.`);
  const caps = shouting(body);
  if (caps) block("all_caps", `ALL CAPS shouting: "${caps}".`);

  const comp = body.match(COMPETITORS)?.[0];
  if (comp) block("competitor", `Mentions another brand: "${comp}".`);
  const cust = CUSTOMER.map((r) => body.match(r)?.[0]).find(Boolean);
  if (cust) block("customer_content", `Looks like a customer review or name: "${cust}". Needs written permission.`);

  if (BAKED_CLAIM.test(body)) {
    const subject = linked ?? named[0] ?? null;
    if (!subject?.baked) block("baked_claim", `"Baked not fried" is only for baked products (Ragi Chips), not ${subject?.name ?? "an unnamed product"}.`);
  }

  for (const m of formatProblems(channel, body)) block("format", m);
  return v;
}

export const isBlocked = (v: Violation[]) => v.some((x) => x.severity === "block");

/**
 * Auto-approve: low-risk Millet 101 posts with a fully clean checklist (no blocks, no warnings) skip the
 * approve click. Telegram and Discord are also scheduled; email goes to the whole list, so a human still
 * schedules it. AUTO_APPROVE=off turns this off.
 */
export function autoApproval(pillar: string, channel: Channel, v: Violation[]): "scheduled" | "approved" | null {
  if (process.env.AUTO_APPROVE === "off" || pillar !== "Millet 101" || v.length) return null;
  return channel === "telegram" || channel === "discord" ? "scheduled" : "approved";
}
