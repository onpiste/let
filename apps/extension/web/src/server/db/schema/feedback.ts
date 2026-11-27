import { relations, sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth";

export const feedbacks = sqliteTable("feedback", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").references(() => users.id, { onDelete: "set null" }),
  type: text("type", { enum: ["thumbs_down", "complaint"] }).notNull(),
  url: text("url"),
  sessionId: text("sessionId"),
  messages: text("messages", { mode: "json" }),
  targetMessage: text("targetMessage", { mode: "json" }),
  userFeedback: text("userFeedback"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
    sql`(strftime('%s','now') * 1000)`,
  ),
});

export const feedbacksRelations = relations(feedbacks, ({ one }) => ({
  user: one(users, { fields: [feedbacks.userId], references: [users.id] }),
}));
