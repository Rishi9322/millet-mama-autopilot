// Team accounts for the dashboard. The founder logs in as "founder" with APP_PASSWORD; teammates register
// with the team invite code (INVITE_CODE, unset = registration closed). Passwords are scrypt-hashed.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { eq } from "drizzle-orm";
import type { DB } from "./db.ts";
import { users } from "./schema.ts";
import { isOwner, same } from "./auth.ts";
import { validEmail } from "./site-store.ts";

const hashOf = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const MIN_PASSWORD = 10;

async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString("base64url")}$${(await hashOf(pw, salt, 32)).toString("base64url")}`;
}
async function checkPassword(pw: string, stored: string) {
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false; // e.g. demo accounts: no password can match
  const want = Buffer.from(hash, "base64url"), got = await hashOf(pw, Buffer.from(salt, "base64url"), 32);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** The session user ("founder" or the email), or null. Same answer for an unknown email and a wrong password. */
export async function login(db: DB, id: string, password: string): Promise<string | null> {
  const who = id.trim().toLowerCase();
  if (who === "founder") return (await isOwner(password)) ? "founder" : null;
  const [u] = await db.select().from(users).where(eq(users.email, who));
  return u && (await checkPassword(password, u.passwordHash)) ? u.email : null;
}

export async function register(db: DB, f: { name: string; email: string; password: string; invite: string }):
  Promise<{ ok: true; user: string; error?: undefined } | { ok: false; error: string }> {
  const code = process.env.INVITE_CODE;
  if (!code) return { ok: false, error: "Registration is closed. Ask the founder to turn it on." };
  if (!(await same(f.invite.trim(), code))) return { ok: false, error: "That invite code is not right. Ask the founder for the team code." };
  const email = f.email.trim().toLowerCase(), name = f.name.trim().slice(0, 60);
  if (!name) return { ok: false, error: "Enter your name." };
  if (!validEmail(email)) return { ok: false, error: "Enter an email like name@example.com." };
  if (f.password.length < MIN_PASSWORD) return { ok: false, error: `Use a password of at least ${MIN_PASSWORD} characters.` };
  const rows = await db.insert(users).values({ email, name, passwordHash: await hashPassword(f.password) }).onConflictDoNothing().returning();
  return rows.length ? { ok: true, user: email } : { ok: false, error: "That email already has an account. Log in instead." };
}

/** A session is only good while its account exists (the founder always does). */
export async function isActive(db: DB, user: string) {
  if (user === "founder") return true;
  return (await db.select({ email: users.email }).from(users).where(eq(users.email, user))).length > 0;
}

export async function removeUser(db: DB, email: string) {
  if (email === "founder") return false;
  return (await db.delete(users).where(eq(users.email, email)).returning()).length > 0;
}
