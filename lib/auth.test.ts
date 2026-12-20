import { test } from "node:test";
import assert from "node:assert/strict";
process.env.APP_PASSWORD = "owner-pass-123";
const { makeSession, readSession, isOwner } = await import("./auth.ts");

test("a session cookie names its user, and is refused when tampered with or expired", async () => {
  const t = await makeSession("asha@example.com", 0);
  assert.equal(await readSession(t, 1000), "asha@example.com");
  assert.equal(await readSession(t.replace("asha", "ravi"), 1000), null); // can't swap the user
  assert.equal(await readSession(t.slice(0, -2) + "xx", 1000), null);
  assert.equal(await readSession(t, 8 * 86400_000), null); // 7-day lifetime
  assert.equal(await readSession(undefined), null);
  assert.equal(await readSession("garbage"), null);
});

test("sessions are signed with the server's secret: a new password logs everyone out", async () => {
  const t = await makeSession("founder", 0);
  process.env.APP_PASSWORD = "rotated-pass-456";
  assert.equal(await readSession(t, 1000), null);
  process.env.APP_PASSWORD = "owner-pass-123";
});

test("the founder logs in with APP_PASSWORD", async () => {
  assert.equal(await isOwner("owner-pass-123"), true);
  assert.equal(await isOwner("owner-pass-12"), false);
  assert.equal(await isOwner(""), false);
});
