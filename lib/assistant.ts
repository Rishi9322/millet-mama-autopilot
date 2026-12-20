// "Ask Mama": the dashboard helper bot. Prompt building and output validation live here (pure, tested);
// app/(dashboard)/assistant-actions.ts does the DB reads, rate limit and the actual call.
import { CHANNELS, PILLARS, PRODUCTS, SEED_TOPICS, productBySku, type Channel } from "./brand.ts";
import { RULES, checkPost, isBlocked } from "./guardrails.ts";
import { MODELS } from "./generate.ts";

export type Turn = { role: "user" | "model"; text: string };
export type Suggestion = { title: string; pillar: string; sku: string | null };
export type Draft = { channel: Channel; body: string; sku: string | null };
export type Reply = { reply: string; topics: Suggestion[]; draft: Draft | null };
export type StateInput = {
  statusCounts: { status: string; n: number }[];
  upcoming: { channel: string; when: string; title: string }[]; // when already formatted in IST
  publishedByPillar: { pillar: string; n: number }[];
};

export const MAX_TURNS = 10;
export const MAX_CHARS = 1000;

/** Untrusted client history -> at most the last 10 well-formed turns, each capped, ending on a user turn. */
export function cleanHistory(input: unknown): Turn[] {
  if (!Array.isArray(input)) return [];
  const turns = input
    .slice(-MAX_TURNS)
    .filter((t): t is Turn => !!t && (t.role === "user" || t.role === "model") && typeof t.text === "string" && !!t.text.trim())
    .map((t) => ({ role: t.role, text: t.text.trim().slice(0, MAX_CHARS) }));
  while (turns[0]?.role === "model") turns.shift(); // Gemini wants the conversation to open with the user
  return turns.at(-1)?.role === "user" ? turns : [];
}

export function stateSummary({ statusCounts, upcoming, publishedByPillar }: StateInput): string {
  const total = publishedByPillar.reduce((s, p) => s + p.n, 0);
  const counts = statusCounts.map((c) => `${c.status} ${c.n}`).join(", ") || "no posts yet";
  const next = upcoming.map((u) => `- ${u.when} IST, ${u.channel}: ${u.title}`).join("\n") || "- nothing scheduled";
  const mix = PILLARS.map((p) => {
    const n = publishedByPillar.find((x) => x.pillar === p.name)?.n ?? 0;
    return `${p.name} ${total ? Math.round((n / total) * 100) : 0}% (target ${p.target}%)`;
  }).join("; ");
  return `Posts by status: ${counts}.\nNext scheduled:\n${next}\nPublished pillar mix (${total} posts): ${mix}.`;
}

export function systemPrompt(state: string): string {
  return `You are "Mama", the helper bot inside the Millet Mama marketing dashboard. You talk to Priya (founder) or her team.
Millet Mama is a 6-person millet snack startup in Pune. Voice: warm, a little cheeky, simple English, short sentences. Be brief and practical.
The dashboard: Calendar (scheduled posts), Create (pick a topic, AI drafts a post per channel), Queue (approve and schedule), History (published and failed), Analytics (14-day trends, funnel, channel results), Team (members and the invite code, founder only). Telegram, Discord and the email newsletter publish automatically; Instagram, Facebook and LinkedIn come out as copy-ready drafts.

PRODUCTS (sku, name, price, facts, sweetener):
${PRODUCTS.map((p) => `- ${p.sku} ${p.name}, Rs ${p.price}. ${p.facts}. Sweetened with: ${p.sweetener}.${p.baked ? " Baked." : ""}`).join("\n")}

CONTENT PILLARS (name: target share of posts): ${PILLARS.map((p) => `${p.name}: ${p.target}%`).join("; ")}.

BRAND RULES (checked automatically on every post): ${RULES.map((r) => r.label).join("; ")}.
Details: never health or medical claims (no cures, prevents, helps with, diabetes, weight loss, blood sugar). "Sugar-free" never for jaggery or cane sugar products. Avoid guilt-free, superfood, miracle, detox, clean eating. Max 2 emojis, max 5 hashtags, no ALL CAPS. Never name other brands, customers or reviews. "Baked not fried" only for Ragi Chips Classic Salted. Do not invent discounts or dates.

PLANNED TOPICS:
${SEED_TOPICS.map((t) => `- ${t.title} [${t.pillar}${t.sku ? `, ${t.sku}` : ""}]`).join("\n")}

CURRENT STATE (live from the database):
${state}

Reply with JSON only, shape: {"reply": string, "topics": [{"title": string, "pillar": one of the pillar names, "sku": a product sku or null}], "draft": {"channel": one of ${CHANNELS.join(" | ")}, "body": string, "sku": string or null} or null}
- "reply" is plain text (no markdown, no HTML), under 120 words.
- Fill "topics" (1-5 items, new ideas not already in the plan, favour pillars below target) only when asked for topic ideas; otherwise [].
- Fill "draft" only when asked to write or draft a post; it must follow every brand rule. Otherwise null.
- If you do not know something (sales numbers, customers), say so. Never make up data.`;
}

export function geminiBody(system: string, history: Turn[]) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: history.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
    generationConfig: { responseMimeType: "application/json", temperature: 0.7, maxOutputTokens: 1024 },
  };
}

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export function validSuggestion(v: unknown): Suggestion | null {
  const t = (v ?? {}) as Record<string, unknown>;
  const title = text(t.title, 200);
  const pillar = PILLARS.find((p) => p.name === t.pillar)?.name;
  const sku = productBySku(typeof t.sku === "string" ? t.sku : null)?.sku ?? null;
  return title && pillar ? { title, pillar, sku } : null;
}

/** Model output is untrusted: keep only fields of the right shape, cap sizes, drop the rest. */
export function parseReply(raw: string): Reply {
  let j: Record<string, unknown>;
  try { j = JSON.parse(raw); } catch { return { reply: text(raw, 2000) || "Sorry, I lost my words. Try again?", topics: [], draft: null }; }
  const topics = (Array.isArray(j.topics) ? j.topics : []).map(validSuggestion).filter((x): x is Suggestion => !!x).slice(0, 5);
  const d = (j.draft ?? null) as Record<string, unknown> | null;
  const body = d && typeof d === "object" ? text(d.body, 4000) : "";
  const channel = (CHANNELS as readonly string[]).includes(String(d?.channel)) ? (d!.channel as Channel) : "telegram";
  const draft = body ? { channel, body, sku: productBySku(String(d?.sku ?? ""))?.sku ?? null } : null;
  return { reply: text(j.reply, 2000) || (draft ? "Here is a draft." : "Hmm, I have nothing useful to add."), topics, draft };
}

/** Same model order and fallback rule as lib/generate.ts. Throws a friendly message on failure. */
export async function askGemini(system: string, history: Turn[]): Promise<Reply> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("The assistant is not set up yet (GEMINI_API_KEY is missing).");
  let lastError = "";
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify(geminiBody(system, history)),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) {
      const data = await res.json();
      return parseReply(data.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
    }
    lastError = res.status === 429 ? "Gemini rate limit reached. Wait a minute and try again." : `Gemini error ${res.status}. Try again.`;
    if (res.status !== 404 && res.status !== 429 && res.status < 500) break;
  }
  throw new Error(lastError);
}

// ---------- "Ask Mama" for shoppers on /site ----------
// Public, so it gets only catalogue facts (no dashboard state), and every reply passes the brand checker.

export const CUSTOMER_FALLBACK =
  "I can't give health or medical advice, so please ask your doctor about that. I'm happy to help with our snacks, prices, what's in each pack, and easy ways to eat millets!";

export function customerPrompt(): string {
  return `You are "Mama", the friendly helper on the Millet Mama shop website. You talk to shoppers.
Millet Mama is a fictional millet snack brand from Pune, made up for a student project: say so if asked whether it is real. Voice: warm, a little cheeky, simple English, short sentences.

PRODUCTS (name, price, facts, sweetened with):
${PRODUCTS.map((p) => `- ${p.name}, Rs ${p.price}. ${p.facts}. Sweetened with: ${p.sweetener}.`).join("\n")}

HOW BUYING WORKS: add snacks to the cart on this page and press "Place order". Because the brand is fictional, nothing is charged or delivered; the order is saved as a wish and the shopper can join the newsletter. There are no discounts or coupons.

RULES:
- Answer only about these products, prices, millets in general, simple recipes and serving ideas, and how this site works. Politely steer anything else back to snacks.
- Never give health, medical or diet advice and never say a product cures, prevents, treats or helps with anything (diabetes, weight loss, blood sugar, PCOS...). If asked, say to ask a doctor.
- Never say "sugar-free" about the jaggery or cane sugar products. Never use guilt-free, superfood, miracle, detox or clean eating.
- Never name other brands or invent reviews, discounts, delivery times, allergens or ingredients not listed above. If you don't know, say to check the pack label.
- Never ask for personal details (phone, address, email, payment).
- Max 2 emojis, no ALL CAPS, no hashtags, no links.

Reply with JSON only: {"reply": string}. "reply" is plain text (no markdown), under 80 words.`;
}

/** Model output is untrusted: a reply that would fail the brand checker never reaches a shopper. */
export function safeCustomerReply(reply: string): string {
  return isBlocked(checkPost({ channel: "discord", body: reply, sku: null })) ? CUSTOMER_FALLBACK : reply;
}
