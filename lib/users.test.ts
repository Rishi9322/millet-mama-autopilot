import { test } from "node:test";
import assert from "node:assert/strict";
process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
process.env.APP_PASSWORD = "owner-pass-123";
process.env.INVITE_CODE = "team-code-789";
const { getDb } = await import("./db.ts");
const { register, login } = await import("./users.ts");
const db = await getDb();

test("a teammate with the invite code can register, then log in with email and password", async () => {
  const r = await register(db, { name: "Asha", email: " Asha@Example.com ", password: "ragi-chips-99", invite: "team-code-789" });
  assert.deepEqual(r, { ok: true, user: "asha@example.com" });
  assert.equal(await login(db, "ASHA@example.com", "ragi-chips-99"), "asha@example.com");
  assert.equal(await login(db, "asha@example.com", "wrong-password"), null);
  assert.equal(await login(db, "nobody@example.com", "ragi-chips-99"), null);
});

test("registration refuses a wrong invite code, a short password, a bad email and a taken email", async () => {
  const base = { name: "Ravi", email: "ravi@example.com", password: "jowar-puffs-89", invite: "team-code-789" };
  assert.match((await register(db, { ...base, invite: "guess" })).error!, /invite code/);
  assert.match((await register(db, { ...base, password: "short" })).error!, /10 characters/);
  assert.match((await register(db, { ...base, email: "ravi" })).error!, /email/);
  await register(db, base);
  assert.match((await register(db, base)).error!, /already/);
  delete process.env.INVITE_CODE;
  assert.match((await register(db, { ...base, email: "x@example.com" })).error!, /closed/);
  process.env.INVITE_CODE = "team-code-789";
});

test("the founder logs in as 'founder' with APP_PASSWORD", async () => {
  assert.equal(await login(db, "Founder", "owner-pass-123"), "founder");
  assert.equal(await login(db, "founder", "nope"), null);
});

test("passwords are stored hashed, never as typed", async () => {
  const { users } = await import("./schema.ts");
  const rows = await db.select().from(users);
  assert.ok(rows.length > 0 && rows.every((u) => u.passwordHash.startsWith("scrypt$") && !u.passwordHash.includes("ragi-chips-99")));
});

test("removing a teammate means they can't log in again, and the founder can't be removed", async () => {
  await register(db, { name: "Zoya", email: "zoya@example.com", password: "bajra-cookies-1", invite: "team-code-789" });
  const { removeUser, isActive } = await import("./users.ts");
  assert.equal(await isActive(db, "zoya@example.com"), true);
  assert.equal(await removeUser(db, "zoya@example.com"), true);
  assert.equal(await isActive(db, "zoya@example.com"), false); // an old session cookie stops working for actions
  assert.equal(await login(db, "zoya@example.com", "bajra-cookies-1"), null);
  assert.equal(await removeUser(db, "founder"), false);
  assert.equal(await isActive(db, "founder"), true);
});
