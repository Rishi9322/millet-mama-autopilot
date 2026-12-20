import { test } from "node:test";
import assert from "node:assert/strict";
import { imagePrompt, generateImage, MUSE_URL } from "./image.ts";

test("the image prompt describes the post's scene and product, and rules out text, logos, packaging and people", () => {
  const p = imagePrompt({
    body: "Myth: millets taste bland. Our Masala Jowar Puffs are puffed, not fried, Rs 89.\n\n#MilletMama #JowarPuffs https://x.test/site",
    sku: "MM-JPF-02",
  });
  assert.match(p, /Masala Jowar Puffs/);
  assert.match(p, /puffed/i);
  assert.doesNotMatch(p, /#MilletMama|https?:/); // hashtags and links are not scene material
  for (const rule of [/no text/i, /no logos/i, /no packaging/i, /no people/i]) assert.match(p, rule);
  assert.match(p, /bottom-right corner plain/i); // room for the logo badge
  assert.match(p, /forest-green and saffron/i); // the brand palette, every time
});

test("a post without a product still gets a millet food scene", () => {
  const p = imagePrompt({ body: "Ragi vs jowar vs bajra: how to tell them apart.", sku: null });
  assert.match(p, /millet/i);
});

function fakeFetch(res: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { calls.push({ url: String(url), init }); return res(); }) as typeof fetch;
  return calls;
}

test("generateImage asks Muse Image 2 for one square JPEG with the key as a bearer token", async () => {
  process.env.MUSE_API_KEY = "test-key";
  const calls = fakeFetch(() => Response.json({ data: [{ b64_json: Buffer.from("jpegbytes").toString("base64") }], output_format: "jpeg" }));
  const img = await generateImage("a bowl of millet puffs");
  assert.equal(calls[0].url, MUSE_URL);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer test-key");
  const body = JSON.parse(String(calls[0].init.body));
  assert.deepEqual({ model: body.model, size: body.size, output_format: body.output_format, n: body.n }, { model: "muse-image-2.0", size: "1024x1024", output_format: "jpeg", n: 1 });
  assert.equal(img.mime, "image/jpeg");
  assert.equal(Buffer.from(img.data, "base64").toString(), "jpegbytes");
});

test("generateImage explains the usual failures in plain words", async () => {
  process.env.MUSE_API_KEY = "test-key";
  fakeFetch(() => Response.json({ error: { code: "billing_not_configured", message: "Billing verification failed." } }, { status: 402 }));
  await assert.rejects(generateImage("x"), /billing/i);
  fakeFetch(() => Response.json({ error: { code: "content_policy_violation", message: "blocked" } }, { status: 400 }));
  await assert.rejects(generateImage("x"), /content policy/i);
  delete process.env.MUSE_API_KEY;
  await assert.rejects(generateImage("x"), /MUSE_API_KEY/);
});

test("saving or removing an image sends an approved or scheduled post back to draft, never a published one", async () => {
  process.env.PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
  const { getDb } = await import("./db.ts");
  const { posts, postImages } = await import("./schema.ts");
  const { saveImage, removeImage } = await import("./image.ts");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  const add = async (status: string) => {
    const id = crypto.randomUUID();
    await db.insert(posts).values({ id, topicId: 1, channel: "telegram", body: "b", status, scheduledAt: status === "scheduled" ? new Date() : null, idempotencyKey: id });
    return id;
  };
  const statusOf = async (id: string) => (await db.select().from(posts).where(eq(posts.id, id)))[0];
  const img = { mime: "image/jpeg", data: "eA==" };

  const s = await add("scheduled");
  assert.equal(await saveImage(db, s, img, "p"), true);
  assert.equal((await statusOf(s)).status, "draft");
  assert.equal((await statusOf(s)).scheduledAt, null);
  assert.equal((await db.select().from(postImages).where(eq(postImages.postId, s))).length, 1);
  await saveImage(db, s, { ...img, data: "eQ==" }, "p2"); // a second image replaces the first
  assert.equal((await db.select().from(postImages).where(eq(postImages.postId, s)))[0].data, "eQ==");

  const a = await add("approved");
  await saveImage(db, a, img, "p");
  await db.update(posts).set({ status: "approved" }).where(eq(posts.id, a));
  await removeImage(db, a);
  assert.equal((await statusOf(a)).status, "draft");
  assert.equal((await db.select().from(postImages).where(eq(postImages.postId, a))).length, 0);

  const p = await add("published");
  assert.equal(await saveImage(db, p, img, "p"), false);
  assert.equal((await statusOf(p)).status, "published");
});
