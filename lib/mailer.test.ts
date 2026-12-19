import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

process.env.PGLITE_DIR = "memory://";
delete process.env.DATABASE_URL;
process.env.RESEND_API_KEY = "re_test";
process.env.CRON_SECRET = "test-secret";
process.env.SITE_URL = "https://mm.test";

const { getDb } = await import("./db.ts");
const { subscribers } = await import("./schema.ts");
const { sendNewsletter, sendWelcome, unsubscribeToken, verifyUnsubscribe, unsubscribeUrl } = await import("./mailer.ts");

const db = await getDb();
type Call = { url: string; headers: Record<string, string>; body: { to: string[]; subject: string; text: string; headers?: Record<string, string> }[] | { to: string[] } };
let calls: Call[] = [];
let reply: () => Response = () => Response.json({ data: [{ id: "x" }] });
globalThis.fetch = (async (url: string, init: RequestInit) => {
  calls.push({ url: String(url), headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
  return reply();
}) as typeof fetch;

beforeEach(async () => {
  calls = [];
  reply = () => Response.json({ data: [{ id: "x" }] });
  await db.delete(subscribers);
});

test("unsubscribe tokens verify for their own email only", () => {
  const t = unsubscribeToken("asha@example.com");
  assert.ok(verifyUnsubscribe("asha@example.com", t));
  assert.ok(!verifyUnsubscribe("ravi@example.com", t));
  assert.ok(!verifyUnsubscribe("asha@example.com", t.slice(0, -1) + (t.endsWith("a") ? "b" : "a")));
  assert.ok(!verifyUnsubscribe("asha@example.com", ""));
  assert.match(unsubscribeUrl("asha@example.com"), /^https:\/\/mm\.test\/site\/unsubscribe\?e=.+&t=.+$/);
});

test("newsletter goes to every subscriber in batches of 100, each with its own unsubscribe link", async () => {
  await db.insert(subscribers).values(Array.from({ length: 150 }, (_, i) => ({ email: `p${i}@example.com`, source: "test" })));
  const id = await sendNewsletter("post-1", "Subject: Ragi Chips are back\n\nCrunchy and tiffin-ready.");
  assert.equal(id, "150 recipients");
  assert.equal(calls.length, 2);
  assert.ok(calls.every((c) => c.url === "https://api.resend.com/emails/batch"));
  assert.deepEqual(calls.map((c) => c.headers["Idempotency-Key"]), ["newsletter-post-1-0", "newsletter-post-1-1"]); // retries can't double-send
  const all = calls.flatMap((c) => c.body as { to: string[]; subject: string; text: string; headers: Record<string, string> }[]);
  assert.equal(all.length, 150);
  const first = all.find((m) => m.to[0] === "p0@example.com")!;
  assert.equal(first.subject, "Ragi Chips are back");
  assert.ok(first.text.startsWith("Crunchy and tiffin-ready."));
  assert.ok(first.text.includes(unsubscribeUrl("p0@example.com")));
  assert.equal(first.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.ok(first.headers["List-Unsubscribe"].includes("/api/unsubscribe?"));
});

test("no subscribers is a successful no-op; bad key is a permanent failure; 5xx is retryable", async () => {
  assert.equal(await sendNewsletter("post-2", "Subject: Hi\n\nBody"), "0 recipients");
  assert.equal(calls.length, 0);
  await db.insert(subscribers).values({ email: "a@example.com", source: "t" });
  reply = () => Response.json({ message: "API key is invalid" }, { status: 401 });
  await assert.rejects(sendNewsletter("post-3", "Subject: Hi\n\nBody"), (e: Error & { permanent?: boolean }) => e.permanent === true && /API key/.test(e.message));
  reply = () => new Response("oops", { status: 503 });
  await assert.rejects(sendNewsletter("post-4", "Subject: Hi\n\nBody"), (e: Error & { permanent?: boolean }) => e.permanent === false);
});

test("welcome email is best-effort: never throws, and is skipped without a key", async () => {
  assert.equal(await sendWelcome("new@example.com"), true);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].headers["Idempotency-Key"], "welcome-new@example.com");
  reply = () => new Response("down", { status: 500 });
  assert.equal(await sendWelcome("new@example.com"), false);
  const key = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  calls = [];
  assert.equal(await sendWelcome("new@example.com"), false);
  assert.equal(calls.length, 0);
  process.env.RESEND_API_KEY = key;
});
