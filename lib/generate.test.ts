import { test } from "node:test";
import assert from "node:assert/strict";
import { toBody, buildMessages } from "./generate.ts";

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
