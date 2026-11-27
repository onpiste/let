import { relations, sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth";

// Define as literal array for SQLite enum
export const imageStatus = ["PROCESSING", "DONE"] as const;

export const images = sqliteTable("image", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  imageId: text("imageId").notNull().unique(),
  state: text("state").notNull().default("PROCESSING"),
  metadata: text("metadata"), // Store JSON as text
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).$defaultFn(
    () => sql`(strftime('%s', 'now') * 1000)`,
  ),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).$defaultFn(
    () => sql`(strftime('%s', 'now') * 1000)`,
  ),
});

export const imagesRelations = relations(images, ({ one }) => ({
  user: one(users, { fields: [images.userId], references: [users.id] }),
}));
