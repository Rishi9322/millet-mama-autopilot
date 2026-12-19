import { test } from "node:test";
import assert from "node:assert/strict";
import { toBody, buildMessages, geminiRequest, generatePost, MODELS } from "./generate.ts";

test("tries the cheapest model first and falls back only when it is unavailable or rate-limited", async () => {
  process.env.GEMINI_API_KEY = "test";
  const tried: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    tried.push(String(url).match(/models\/([^:]+)/)![1]);
    if (tried.length === 1) return new Response("{}", { status: 429 });
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"body":"Crunch time."}' }] } }] });
  }) as typeof fetch;
  try {
    assert.equal(await generatePost({ channel: "telegram", topic: "t", pillar: "p", sku: null }), "Crunch time.");
    assert.deepEqual(tried, [...MODELS]);
    assert.match(MODELS[0], /lite/);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("Gemini request puts brand rules in the system instruction and asks for JSON", () => {
  const req = geminiRequest({ channel: "discord", topic: "A day in our Pune kitchen", pillar: "Behind the scenes", sku: null });
  assert.match(req.systemInstruction.parts[0].text, /Millet Mama/);
  assert.match(req.contents[0].parts[0].text, /A day in our Pune kitchen/);
  assert.equal(req.contents[0].role, "user");
  assert.equal(req.generationConfig.responseMimeType, "application/json");
});

test("email output becomes a Subject line plus body", () => {
  assert.equal(toBody("email_draft", '{"subject":"Ragi, but make it breakfast","body":"Hi there"}'), "Subject: Ragi, but make it breakfast\n\nHi there");
});

test("other channels use body only, trimmed", () => {
  assert.equal(toBody("telegram", '{"body":"  Crunch time.  "}'), "Crunch time.");
});

test("broken model output throws a readable error", () => {
  assert.throws(() => toBody("telegram", "not json"), /AI returned/);
  assert.throws(() => toBody("telegram", '{"text":"x"}'), /AI returned/);
});

test("prompt includes product facts, channel rules and the fix list on retry", () => {
  const msgs = buildMessages({
    channel: "telegram",
    topic: "Weekend combo",
    pillar: "Offers and launches",
    sku: "MM-BCK-03",
    fixes: ['"sugar-free" used for a product sweetened with jaggery'],
  });
  const all = msgs.map((m) => m.content).join("\n");
  assert.match(all, /Bajra Jaggery Cookies/);
  assert.match(all, /jaggery/);
  assert.match(all, /Hinglish/); // allowed on Telegram
  assert.match(all, /Fix these problems/);
});
