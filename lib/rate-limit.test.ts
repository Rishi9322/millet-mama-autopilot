import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit } from "./rate-limit.ts";

test("allows `max` hits per window per key, then blocks until the window passes", () => {
  let now = 0;
  const hit = rateLimit({ max: 3, windowMs: 1000, now: () => now });
  assert.deepEqual([hit("a"), hit("a"), hit("a"), hit("a")], [true, true, true, false]);
  assert.equal(hit("b"), true); // other keys unaffected
  now = 1001;
  assert.equal(hit("a"), true);
});
