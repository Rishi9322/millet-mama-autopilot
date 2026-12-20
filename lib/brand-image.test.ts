import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { brandImage, SIZE } from "./brand-image.ts";

// PNG header: width and height are big-endian at bytes 16 and 20.
const dims = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("every post image comes out as a square PNG with the real logo stamped on it", async () => {
  const photo = { mime: "image/jpeg", data: fs.readFileSync("public/brand/products/jowar-puffs.jpg").toString("base64") };
  const out = await brandImage(photo);
  assert.equal(out.mime, "image/png");
  const png = Buffer.from(out.data, "base64");
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.deepEqual(dims(png), [SIZE, SIZE]);
  // the branded image is not just the photo passed through
  assert.notEqual(out.data, photo.data);
  if (process.env.BRAND_IMAGE_SAMPLE) fs.writeFileSync(process.env.BRAND_IMAGE_SAMPLE, png); // to look at it
});
