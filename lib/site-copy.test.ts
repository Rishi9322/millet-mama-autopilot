import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { checkPost } from "./guardrails.ts";
import { SITE_COPY, siteProducts } from "./site-copy.ts";

// The brand site is marketing copy too: it must obey the same "never say" rules as every post.
test("every line of brand-site copy passes the brand guardrails", () => {
  const lines: [string, string | null][] = [
    ...Object.values(SITE_COPY).flat().flatMap((l) => (typeof l === "string" ? [l] : [l.q, l.a])).map((l): [string, null] => [l, null]),
    ...siteProducts().flatMap((p) => [p.name, p.blurb, ...p.tags].map((l): [string, string] => [l, p.sku])), // checked against its own product
  ];
  assert.ok(lines.length > 20);
  for (const [line, sku] of lines) {
    const hits = checkPost({ channel: "telegram", body: line, sku }).filter((v) => v.rule !== "format");
    assert.deepEqual(hits, [], `"${line}" breaks: ${hits.map((h) => h.message).join(" ")}`);
  }
});

test("'baked not fried' appears only on the baked product", () => {
  for (const p of siteProducts()) {
    const all = [p.blurb, ...p.tags].join(" ").toLowerCase();
    if (all.includes("baked not fried")) assert.equal(p.sku, "MM-RCH-01");
  }
});

test("ragi chips, jowar puffs and bajra cookies show their product shot, and every shot file exists", () => {
  const ps = siteProducts();
  for (const sku of ["MM-RCH-01", "MM-JPF-02", "MM-BCK-03"]) assert.ok(ps.find((p) => p.sku === sku)!.photo, `${sku} has no photo`);
  for (const p of ps) if (p.photo) assert.ok(existsSync(new URL(`../public${p.photo}`, import.meta.url)), `${p.photo} missing`);
});

test("sweetened products say what they are sweetened with, and the launch product is marked as not on sale", () => {
  const ps = siteProducts();
  assert.ok(ps.find((p) => p.sku === "MM-BCK-03")!.tags.some((t) => /jaggery/i.test(t)));
  assert.ok(ps.find((p) => p.sku === "MM-RCC-05")!.tags.some((t) => /15 Jan/i.test(t)));
  assert.equal(ps.length, 8);
});
