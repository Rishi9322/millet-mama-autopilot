// Dashboard password check (HTTP basic auth, any username), shared by proxy.ts and the dashboard's
// server actions so that an action stays protected even if a proxy matcher ever misses a path.
// Open when APP_PASSWORD is unset (local development).

const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

/** Constant-time compare (both sides hashed, so length doesn't leak either). */
async function same(a: string, b: string) {
  const [x, y] = await Promise.all([digest(a), digest(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** The password inside a Basic auth header, or "" if absent/malformed. */
export function passwordFrom(authorization: string | null) {
  const [scheme, encoded] = (authorization ?? "").split(" ");
  try { return scheme === "Basic" && encoded ? atob(encoded).split(":").slice(1).join(":") : ""; } catch { return ""; }
}

export async function authorized(authorization: string | null, password = process.env.APP_PASSWORD) {
  if (!password) return true;
  const given = passwordFrom(authorization);
  return !!given && (await same(given, password));
}
