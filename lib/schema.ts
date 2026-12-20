import { pgTable, serial, text, integer, timestamp, jsonb } from "drizzle-orm/pg-core";

export const topics = pgTable("topics", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  pillar: text("pillar").notNull(),
  productSku: text("product_sku"),
  status: text("status").notNull().default("idea"), // idea | used
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// status: draft -> approved -> scheduled -> publishing -> published | failed
export const posts = pgTable("posts", {
  id: text("id").primaryKey(), // uuid made in code
  topicId: integer("topic_id").notNull().references(() => topics.id),
  channel: text("channel").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("draft"),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  externalId: text("external_id"),
  attempts: integer("attempts").notNull().default(0),
  lastError: text("last_error"),
  idempotencyKey: text("idempotency_key").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// One AI image per post, kept apart from posts so lists of posts never load image bytes.
export const postImages = pgTable("post_images", {
  postId: text("post_id").primaryKey().references(() => posts.id, { onDelete: "cascade" }),
  mime: text("mime").notNull(),
  data: text("data").notNull(), // base64 PNG, ~2.6 MB a post. ponytail: Supabase free tier fits ~190; past that, store the AI JPEG and brand it when served
  prompt: text("prompt").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const publishLog = pgTable("publish_log", {
  id: serial("id").primaryKey(),
  postId: text("post_id").notNull().references(() => posts.id),
  attemptNo: integer("attempt_no").notNull(),
  result: text("result").notNull(), // success | error | blocked
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Brand site (/site): first-party tracking, newsletter and order requests. No third-party trackers.
export const siteEvents = pgTable("site_events", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(), // see EVENTS in site-store.ts
  sku: text("sku"),
  label: text("label"),
  session: text("session").notNull(), // random per-tab id, not a person
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subscribers = pgTable("subscribers", {
  email: text("email").primaryKey(),
  source: text("source").notNull(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }), // null until the email's confirm link is used
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// An order wish: the shopper pressed "Place order". Nothing ships yet (fictional brand), so no email or
// payment is taken; the row is a demand signal (what people wanted, how much) for the founder.
export const orders = pgTable("orders", {
  id: serial("id").primaryKey(),
  session: text("session").notNull(),
  items: jsonb("items").notNull().$type<{ sku: string; qty: number; price: number }[]>(),
  total: integer("total").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Dashboard team accounts (the founder also has a built-in login, see lib/users.ts).
export const users = pgTable("users", {
  email: text("email").primaryKey(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Small key/value flags, e.g. the day the founder's digest last went out (claimed atomically).
export const appState = pgTable("app_state", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Post = typeof posts.$inferSelect;
export type Topic = typeof topics.$inferSelect;
