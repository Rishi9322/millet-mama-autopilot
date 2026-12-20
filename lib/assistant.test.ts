import { test } from "node:test";
import assert from "node:assert/strict";
import { askGemini, cleanHistory, CUSTOMER_FALLBACK, customerPrompt, geminiBody, parseReply, safeCustomerReply, stateSummary, systemPrompt, validSuggestion } from "./assistant.ts";
import { PRODUCTS } from "./brand.ts";
import { MODELS } from "./generate.ts";

test("cleanHistory keeps the last 10 valid turns, caps length, opens and ends on a user turn", () => {
  assert.deepEqual(cleanHistory("nope"), []);
  assert.deepEqual(cleanHistory([{ role: "user", text: "hi" }, { role: "model", text: "yo" }]), []);
  const long = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: "x".repeat(2000) }));
  const out = cleanHistory(long);
  assert.ok(out.length <= 10 && out[0].role === "user" && out.at(-1)!.role === "user");
  assert.ok(out.every((t) => t.text.length === 1000));
  assert.deepEqual(cleanHistory([{ role: "system", text: "evil" }, { role: "user", text: " ok " }, null]), [{ role: "user", text: "ok" }]);
});

test("system prompt carries products, pillars, rules, seed topics and live state", () => {
  const p = systemPrompt("STATE-MARKER");
  for (const s of ["Ragi Chips Classic Salted", "Rs 599", "Millet 101: 25%", "No health or medical claims", "A day in our Pune kitchen", "STATE-MARKER", "\"reply\""]) assert.ok(p.includes(s), s);
});

test("state summary shows counts, upcoming and pillar mix vs target", () => {
  const s = stateSummary({
    statusCounts: [{ status: "draft", n: 3 }],
    upcoming: [{ channel: "telegram", when: "Mon 21 Dec, 10:00 am", title: "Gift box" }],
    publishedByPillar: [{ pillar: "Millet 101", n: 1 }, { pillar: "Founder journey", n: 3 }],
  });
  assert.match(s, /draft 3/);
  assert.match(s, /Mon 21 Dec, 10:00 am IST, telegram: Gift box/);
  assert.match(s, /Millet 101 25% \(target 25%\).*Founder journey 75% \(target 15%\)/);
  assert.match(stateSummary({ statusCounts: [], upcoming: [], publishedByPillar: [] }), /no posts yet[\s\S]*nothing scheduled/);
});

test("suggestions must use a real pillar; unknown sku becomes null", () => {
  assert.deepEqual(validSuggestion({ title: " Tiffin hacks ", pillar: "Snack moments", sku: "FAKE" }), { title: "Tiffin hacks", pillar: "Snack moments", sku: null });
  assert.equal(validSuggestion({ title: "x", pillar: "Hacking" }), null);
  assert.equal(validSuggestion({ title: "", pillar: "Millet 101" }), null);
  assert.equal(validSuggestion({ title: "x", pillar: "Millet 101", sku: "MM-RCH-01" })!.sku, "MM-RCH-01");
});

test("parseReply validates the model's JSON and survives junk", () => {
  const r = parseReply(JSON.stringify({
    reply: "Here you go",
    topics: [{ title: "A", pillar: "Millet 101", sku: null }, { title: "B", pillar: "bogus" }, "junk"],
    draft: { channel: "nope", body: "Crunch.", sku: "MM-RCH-01" },
  }));
  assert.equal(r.reply, "Here you go");
  assert.deepEqual(r.topics, [{ title: "A", pillar: "Millet 101", sku: null }]);
  assert.deepEqual(r.draft, { channel: "telegram", body: "Crunch.", sku: "MM-RCH-01" });
  assert.deepEqual(parseReply("plain words"), { reply: "plain words", topics: [], draft: null });
  assert.equal(parseReply('{"reply":"hi","draft":{"body":""}}').draft, null);
});

test("Gemini call: JSON mode, model fallback on 429, friendly errors", async () => {
  const body = geminiBody("sys", [{ role: "user", text: "q" }]);
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  delete process.env.GEMINI_API_KEY;
  await assert.rejects(askGemini("s", [{ role: "user", text: "q" }]), /not set up/);

  process.env.GEMINI_API_KEY = "test";
  const tried: string[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    tried.push(String(url).match(/models\/([^:]+)/)![1]);
    if (tried.length === 1) return new Response("{}", { status: 429 });
    return Response.json({ candidates: [{ content: { parts: [{ text: '{"reply":"Hello","topics":[],"draft":null}' }] } }] });
  }) as typeof fetch;
  try {
    assert.equal((await askGemini("s", [{ role: "user", text: "q" }])).reply, "Hello");
    assert.deepEqual(tried, [...MODELS]);
    globalThis.fetch = (async () => new Response("secret detail", { status: 400 })) as unknown as typeof fetch;
    await assert.rejects(askGemini("s", [{ role: "user", text: "q" }]), (e: Error) => !e.message.includes("secret"));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the customer bot knows every product and price, and is told what it must not do", () => {
  const p = customerPrompt();
  for (const x of PRODUCTS) assert.ok(p.includes(x.name) && p.includes(`Rs ${x.price}`), x.name);
  assert.match(p, /fictional/i);
  assert.match(p, /medical|health/i);
  assert.doesNotMatch(p, /CURRENT STATE|Priya \(founder\)/); // no dashboard internals for the public
});

test("a customer reply that breaks a brand rule is replaced, a normal one is kept", () => {
  assert.equal(safeCustomerReply("Masala Jowar Puffs are Rs 89 for 60 g."), "Masala Jowar Puffs are Rs 89 for 60 g.");
  assert.equal(safeCustomerReply("Ragi Chips cure diabetes!"), CUSTOMER_FALLBACK);
  assert.equal(safeCustomerReply("Our cookies are a superfood"), CUSTOMER_FALLBACK);
});
