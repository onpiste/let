import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const taskExecutions = sqliteTable("task_executions", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("userId").notNull(),
  taskId: text("taskId"), // Optional - for task execution tracking
  taskTitle: text("taskTitle").notNull(),
  status: text("status", { enum: ["success", "failed", "cancelled"] })
    .notNull()
    .default("success"),
  useCase: text("useCase", {
    enum: ["summary", "planner", "navigator", "scraper", "ask"],
  }).notNull(),
  totalTokens: integer("totalTokens").notNull().default(0),
  promptTokens: integer("promptTokens").notNull().default(0),
  completionTokens: integer("completionTokens").notNull().default(0),
  executionTimeMs: integer("executionTimeMs").default(0),
  url: text("url"), // Optional - the URL where the task was executed
  timestamp: integer("timestamp", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" }),
});

export type TaskExecution = typeof taskExecutions.$inferSelect;
export type NewTaskExecution = typeof taskExecutions.$inferInsert;
