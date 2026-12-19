import { test } from "node:test";
import assert from "node:assert/strict";
import { authorized, passwordFrom } from "./auth.ts";

const basic = (user: string, pw: string) => "Basic " + btoa(`${user}:${pw}`);

test("basic auth: right password in, wrong/missing/malformed out, open when no password is set", async () => {
  assert.equal(await authorized(basic("any", "s3cret:x"), "s3cret:x"), true); // colons in passwords survive
  assert.equal(await authorized(basic("any", "nope"), "s3cret:x"), false);
  assert.equal(await authorized(null, "s3cret:x"), false);
  assert.equal(await authorized("Basic %%%not-base64", "s3cret:x"), false);
  assert.equal(await authorized(null, ""), true);
  assert.equal(passwordFrom("Bearer abc"), "");
});
