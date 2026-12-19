// Fixed-window rate limit kept in memory, keyed by client IP.
// ponytail: per server instance, so a determined attacker spread across instances gets a little more;
// add a Vercel Firewall rate-limit rule (or Upstash) if the public endpoints are ever hammered.
export function rateLimit({ max, windowMs, now = Date.now }: { max: number; windowMs: number; now?: () => number }) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (key: string) => {
    const t = now();
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.reset <= t) hits.delete(k); // stay small
    const h = hits.get(key);
    if (!h || h.reset <= t) { hits.set(key, { n: 1, reset: t + windowMs }); return true; }
    return ++h.n <= max;
  };
}

/** Client IP as Vercel reports it. Used only as a rate-limit key, never stored. */
export const ipFrom = (h: Headers) => h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
