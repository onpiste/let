import { relations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { users } from "./auth";

export const myFolders = sqliteTable(
  "myFolder",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`,
    ),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`,
    ),
  },
  (table) => {
    return {
      userIdIdx: index("myFolder_userId_idx").on(table.userId),
    };
  },
);

export const libraryImages = sqliteTable(
  "libraryImage",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    name: text("name").notNull(),
    folderId: text("folderId")
      .notNull()
      .references(() => myFolders.id, { onDelete: "cascade" }),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    cloudflareUrl: text("cloudflareUrl"),
    altText: text("altText"),
    size: integer("size").notNull(),
    format: text("format").notNull(),
    width: integer("width"),
    height: integer("height"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`,
    ),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`,
    ),
  },
  (table) => {
    return {
      userIdIdx: index("libraryImage_userId_idx").on(table.userId),
      folderIdIdx: index("libraryImage_folderId_idx").on(table.folderId),
    };
  },
);

export const myFoldersRelations = relations(myFolders, ({ one, many }) => ({
  user: one(users, { fields: [myFolders.userId], references: [users.id] }),
  images: many(libraryImages),
}));

export const libraryImagesRelations = relations(libraryImages, ({ one }) => ({
  folder: one(myFolders, { fields: [libraryImages.folderId], references: [myFolders.id] }),
  user: one(users, { fields: [libraryImages.userId], references: [users.id] }),
}));
