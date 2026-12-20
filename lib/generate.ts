// AI generation via Google Gemini (generateContent, JSON mode). Server-side only: the key never reaches the browser.
import { PRODUCTS, productBySku, type Channel } from "./brand.ts";

// Cheapest/fastest first. The next one is only tried if a model is gone (404), rate-limited (429) or down (5xx).
export const MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash"] as const;

const BRAND = `You write social posts for Millet Mama, a 6-person millet snack startup in Pune (ragi, jowar, bajra, foxtail millet). Founder: Priya, ex-dietitian.
Voice: warm, a little cheeky, like a friend who knows food but never lectures. Simple English with normal sentence capitalisation (never all lowercase). Short sentences. One idea per post. Proud of Indian grains, not preachy.
Words we like: millet, crunchy, honest ingredients, tiffin-ready, desk snack, no maida, grandma-approved. "Baked not fried" ONLY for Ragi Chips Classic Salted (the only baked product).
NEVER: health or medical claims (never say a product cures, treats, prevents or helps with anything: diabetes, weight loss, PCOS, cholesterol, blood sugar). Never promise weight loss.
NEVER say "sugar-free" for anything with jaggery or cane sugar. Never use the words guilt-free, superfood, miracle, detox, clean eating.
NEVER name other brands, competitors, customers, or quote reviews/testimonials. Do not invent people's names except Priya.
Max 2 emojis. Max 5 hashtags. No ALL CAPS words. Prices in Rs. Do not invent discounts or dates that are not in the topic.
Products: ${PRODUCTS.map((p) => `${p.name} Rs ${p.price} (${p.facts}; sweetened with: ${p.sweetener})`).join("; ")}.`;

const FORMAT: Record<Channel, string> = {
  telegram: "Telegram channel post: short (40-90 words), friendly, offer-led, one clear call to action. Light Hinglish is welcome (e.g. \"snack-time ka scene sorted\"). Max 2 hashtags.",
  discord: "Discord community post: short (40-90 words), friendly, offer-led, conversational, ends with a question to the community. Simple English. No hashtags.",
  instagram_draft: "Instagram caption: under 120 words, visual-first (describe what the photo shows in the first line), exactly 3-5 hashtags at the end, end with a soft call to action. Light Hinglish OK.",
  facebook_draft: "Facebook Page post: 60-120 words, warm and conversational like talking to neighbours, one product or tip, end with a question to invite comments. At most 3 hashtags. Light Hinglish OK.",
  linkedin_draft: "LinkedIn post in Priya's own first-person founder voice: 150-220 words, a lesson or a story, no hard selling, at most 3 hashtags. No Hinglish.",
  email_draft: 'Email newsletter: JSON must also include "subject" (under 45 characters). Body: one short main story, one product highlight, one recipe or tip, 120-200 words. No hashtags. No Hinglish.',
};

export type GenInput = { channel: Channel; topic: string; pillar: string; sku: string | null; fixes?: string[] };

export function buildMessages({ channel, topic, pillar, sku, fixes }: GenInput) {
  const p = productBySku(sku);
  let user = `Topic: ${topic}\nContent pillar: ${pillar}\n`;
  user += p ? `Feature this product: ${p.name}, Rs ${p.price}. Facts: ${p.facts}. Sweetened with: ${p.sweetener}.\n` : "No specific product; keep it about the topic.\n";
  user += `Format: ${FORMAT[channel]}\n`;
  if (fixes?.length) user += `\nYour previous draft broke our brand rules. Fix these problems:\n- ${fixes.join("\n- ")}\n`;
  user += `\nReply with JSON only: {"body": "..."${channel === "email_draft" ? ', "subject": "..."' : ""}}`;
  return [
    { role: "system" as const, content: BRAND },
    { role: "user" as const, content: user },
  ];
}

export function toBody(channel: Channel, raw: string): string {
  let j: { body?: unknown; subject?: unknown };
  try { j = JSON.parse(raw); } catch { throw new Error("AI returned something that is not JSON. Try again."); }
  if (typeof j.body !== "string" || !j.body.trim()) throw new Error("AI returned JSON without a post body. Try again.");
  const body = j.body.trim();
  if (channel === "email_draft") return `Subject: ${String(j.subject ?? "").trim()}\n\n${body}`;
  return body;
}

export function geminiRequest(input: GenInput) {
  const [system, user] = buildMessages(input);
  return {
    systemInstruction: { parts: [{ text: system.content }] },
    contents: [{ role: "user", parts: [{ text: user.content }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.8, maxOutputTokens: 1024 },
  };
}

export async function generatePost(input: GenInput): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set.");
  let lastError = "";
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" }, // key in a header, never in the URL
      body: JSON.stringify(geminiRequest(input)),
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) {
      const data = await res.json();
      return toBody(input.channel, data.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
    }
    lastError = res.status === 429 ? "Gemini rate limit reached (free tier). Wait a minute and try again." : `Gemini error ${res.status}: ${(await res.text()).slice(0, 200)}`;
    if (res.status !== 404 && res.status !== 429 && res.status < 500) break; // bad request/key: another model won't help
  }
  throw new Error(lastError);
}
