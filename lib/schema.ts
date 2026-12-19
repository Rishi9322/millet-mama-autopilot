import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";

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

export const publishLog = pgTable("publish_log", {
  id: serial("id").primaryKey(),
  postId: text("post_id").notNull().references(() => posts.id),
  attemptNo: integer("attempt_no").notNull(),
  result: text("result").notNull(), // success | error | blocked
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Post = typeof posts.$inferSelect;
export type Topic = typeof topics.$inferSelect;
