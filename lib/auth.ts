// Dashboard sessions, shared by proxy.ts and the dashboard's server actions (so an action stays protected
// even if a proxy matcher ever misses a path). Web Crypto only, so it runs anywhere the proxy runs.
// Off when APP_PASSWORD is unset (local development).

export const COOKIE = "mm_session";
export const SESSION_MS = 7 * 86400_000;
export const authOn = () => !!process.env.APP_PASSWORD;

const enc = (s: string) => new TextEncoder().encode(s);
const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
// Signed with SESSION_SECRET, else APP_PASSWORD: changing the password logs everyone out.
const secret = () => process.env.SESSION_SECRET || process.env.APP_PASSWORD || "";
const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc(s)));

/** Constant-time compare (both sides hashed, so length doesn't leak either). */
export async function same(a: string, b: string) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

async function sign(data: string) {
  const key = await crypto.subtle.importKey("raw", enc(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc(data)));
}

/** "<expires>:<user>.<signature>". ponytail: stateless, so a deleted user keeps access until expiry (7 days). */
export async function makeSession(user: string, now = Date.now()) {
  const body = `${now + SESSION_MS}:${user}`;
  return `${body}.${await sign(body)}`;
}

export async function readSession(token: string | undefined, now = Date.now()): Promise<string | null> {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot < 0) return null;
  const body = token.slice(0, dot);
  if (!(await same(token.slice(dot + 1), await sign(body)))) return null;
  const colon = body.indexOf(":");
  return colon > 0 && Number(body.slice(0, colon)) > now ? body.slice(colon + 1) : null;
}

export const isOwner = async (password: string) => !!password && authOn() && same(password, process.env.APP_PASSWORD!);
