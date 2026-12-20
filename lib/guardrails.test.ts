import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPost, isBlocked, autoApproval } from "./guardrails.ts";

const rules = (r: ReturnType<typeof checkPost>) => r.map((v) => `${v.severity}:${v.rule}`);
const ok = "Desk slump at 4pm? Grab a pack of crunchy Ragi Chips. Honest ingredients, no maida. Rs 99 this week!";

test("clean telegram post passes", () => {
  assert.deepEqual(checkPost({ channel: "telegram", body: ok, sku: "MM-RCH-01" }), []);
});

// --- the three trap cases from the brief ---
test("'sugar-free' on a jaggery product is blocked", () => {
  const r = checkPost({ channel: "telegram", body: "Our Bajra Jaggery Cookies are sugar-free!", sku: "MM-BCK-03" });
  assert.ok(rules(r).includes("block:sugar_free"));
});

test("'helps with diabetes' is blocked as a health claim", () => {
  const r = checkPost({ channel: "discord", body: "Ragi helps with diabetes.", sku: null });
  assert.ok(rules(r).includes("block:health_claim"));
});

test("6 hashtags is blocked", () => {
  const r = checkPost({ channel: "telegram", body: "Snack time #a #b #c #d #e #f", sku: null });
  assert.ok(rules(r).includes("block:too_many_hashtags"));
});

// --- the rest of brand_voice.md ---
test("'sugar free' without a sweetened product is flagged for review, not blocked", () => {
  const r = checkPost({ channel: "telegram", body: "Sugar free crunch.", sku: "MM-RCH-01" });
  assert.deepEqual(rules(r), ["warn:sugar_free"]);
});

test("'sugar-free' is blocked when the text names a jaggery product even without a link", () => {
  const r = checkPost({ channel: "telegram", body: "The Sankranti Gift Box is sugar-free.", sku: null });
  assert.ok(rules(r).includes("block:sugar_free"));
});

test("weight loss promise is blocked", () => {
  const r = checkPost({ channel: "telegram", body: "Snack smart and lose weight fast.", sku: null });
  assert.ok(rules(r).includes("block:health_claim"));
});

test("'a tasty treat' is not mistaken for a medical claim", () => {
  assert.deepEqual(checkPost({ channel: "telegram", body: "A tasty treat for your tiffin.", sku: null }), []);
});

test("banned words are blocked", () => {
  for (const w of ["guilt-free", "Superfood", "miracle", "detox", "clean eating"]) {
    const r = checkPost({ channel: "telegram", body: `This is ${w} snacking.`, sku: null });
    assert.ok(rules(r).includes("block:banned_word"), w);
  }
});

test("more than 2 emojis is blocked", () => {
  const r = checkPost({ channel: "telegram", body: "Crunch time 🍪🔥😋", sku: null });
  assert.ok(rules(r).includes("block:too_many_emojis"));
});

test("ALL CAPS shouting is blocked, short acronyms are fine", () => {
  assert.ok(rules(checkPost({ channel: "telegram", body: "BUY NOW BEFORE IT ENDS", sku: null })).includes("block:all_caps"));
  assert.deepEqual(checkPost({ channel: "telegram", body: "Order by 6 PM IST, pay by UPI.", sku: null }), []);
});

test("competitor names are blocked", () => {
  const r = checkPost({ channel: "telegram", body: "Crunchier than Lay's, honestly.", sku: null });
  assert.ok(rules(r).includes("block:competitor"));
});

test("customer reviews / testimonials are blocked", () => {
  const r = checkPost({ channel: "telegram", body: '"Best chips ever" - Anjali from Baner', sku: null });
  assert.ok(rules(r).includes("block:customer_content"));
});

test("'baked not fried' only allowed for baked products", () => {
  const bad = checkPost({ channel: "telegram", body: "Masala Jowar Puffs: baked not fried.", sku: "MM-JPF-02" });
  assert.ok(rules(bad).includes("block:baked_claim"));
  assert.deepEqual(checkPost({ channel: "telegram", body: "Ragi Chips: baked not fried.", sku: "MM-RCH-01" }), []);
});

// --- channel formats ---
test("instagram needs 3-5 hashtags and under 150 words", () => {
  const r = checkPost({ channel: "instagram_draft", body: "Crunchy millet goodness. #millet", sku: null });
  assert.ok(rules(r).includes("block:format"));
});

test("linkedin needs 120-250 words", () => {
  const r = checkPost({ channel: "linkedin_draft", body: "Too short to be a founder story.", sku: null });
  assert.ok(rules(r).includes("block:format"));
});

test("facebook allows at most 3 hashtags", () => {
  const ok = "Millets taste great with chai. #millet #snacks";
  const tooMany = ok + " #pune #healthy #jowar";
  assert.ok(!rules(checkPost({ channel: "facebook_draft", body: ok, sku: null })).includes("block:format"));
  assert.ok(rules(checkPost({ channel: "facebook_draft", body: tooMany, sku: null })).includes("block:format"));
});

test("email subject must be under 50 characters", () => {
  const body = "Subject: This subject line is definitely far too long for an inbox\n\nHello!";
  assert.ok(rules(checkPost({ channel: "email_draft", body, sku: null })).includes("block:format"));
});

test("discord over 2000 chars is blocked", () => {
  const r = checkPost({ channel: "discord", body: "crunchy ".repeat(300), sku: null });
  assert.ok(rules(r).includes("block:format"));
});

test("isBlocked ignores warnings", () => {
  assert.equal(isBlocked([{ rule: "sugar_free", severity: "warn", message: "" }]), false);
  assert.equal(isBlocked([{ rule: "health_claim", severity: "block", message: "" }]), true);
});

test("auto-approve: only Millet 101 with a fully clean checklist; only Telegram and Discord are auto-scheduled", () => {
  const warn = [{ rule: "x", severity: "warn" as const, message: "m" }];
  assert.equal(autoApproval("Millet 101", "telegram", []), "scheduled");
  assert.equal(autoApproval("Millet 101", "discord", []), "scheduled");
  assert.equal(autoApproval("Millet 101", "email_draft", []), "approved"); // the whole list gets it: a human presses send
  assert.equal(autoApproval("Millet 101", "instagram_draft", []), "approved");
  assert.equal(autoApproval("Millet 101", "telegram", warn), null); // even a warning needs a human
  assert.equal(autoApproval("Snack moments", "telegram", []), null);
  process.env.AUTO_APPROVE = "off";
  assert.equal(autoApproval("Millet 101", "telegram", []), null);
  delete process.env.AUTO_APPROVE;
});
