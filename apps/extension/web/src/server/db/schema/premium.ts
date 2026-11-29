import { relations, sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { users } from "./auth";

// Membership plan table
export const plans = sqliteTable("plan", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(), // FREE, BASIC, PRO
  monthlyCredits: integer("monthlyCredits").notNull(), // Monthly credits
  price: integer("price"), // Price (in cents)
  features: text("features"), // Feature list in JSON format
  createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
    sql`(strftime('%s','now') * 1000)`
  ),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(
    sql`(strftime('%s','now') * 1000)`
  )
});

// Credit log table
export const creditLogs = sqliteTable(
  "creditLog",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(), // Can be positive (credit) or negative (debit)
    balance: integer("balance").notNull(), // Balance after the operation
    action: text("action").notNull(), // Action type: MONTHLY_RESET, IMAGE_PROCESS, SEO_BOOST, etc.
    description: text("description"), // Detailed description
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`
    )
  },
  (table) => ({
    userIdIdx: index("creditLog_userId_idx").on(table.userId)
  })
);

// Define relations
export const creditLogsRelations = relations(creditLogs, ({ one }) => ({
  user: one(users, { fields: [creditLogs.userId], references: [users.id] })
}));

// Invoice table
export const invoices = sqliteTable(
  "invoice",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    stripeInvoiceId: text("stripeInvoiceId").notNull().unique(), // Stripe invoice ID
    stripeSubscriptionId: text("stripeSubscriptionId"), // Associated Stripe subscription ID
    amount: integer("amount").notNull(), // Amount (in cents)
    currency: text("currency").notNull().default("usd"), // Currency
    status: text("status").notNull(), // Status: paid, open, void, uncollectible
    billingReason: text("billingReason"), // Billing reason: subscription_create, subscription_cycle, etc.
    periodStart: integer("periodStart", { mode: "timestamp_ms" }), // Billing period start
    periodEnd: integer("periodEnd", { mode: "timestamp_ms" }), // Billing period end
    paymentMethod: text("paymentMethod"), // Payment method
    invoiceUrl: text("invoiceUrl"), // Stripe invoice URL
    invoicePdf: text("invoicePdf"), // PDF download link
    metadata: text("metadata"), // JSON field for storing any additional information
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`
    )
  },
  (table) => ({
    userIdIdx: index("invoice_userId_idx").on(table.userId)
  })
);

// Define invoice relations
export const invoicesRelations = relations(invoices, ({ one }) => ({
  user: one(users, { fields: [invoices.userId], references: [users.id] })
}));

// Flexible credits table
export const flexibleCredits = sqliteTable(
  "flexibleCredit",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull().default(0), // Current balance
    totalPurchased: integer("totalPurchased").notNull().default(0), // Total purchased
    totalUsed: integer("totalUsed").notNull().default(0), // Total used
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`
    ),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`
    )
  },
  (table) => ({
    userIdIdx: index("flexibleCredit_userId_idx").on(table.userId)
  })
);

// Flexible credit log table
export const flexibleCreditLogs = sqliteTable(
  "flexibleCreditLog",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("userId")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(), // Can be positive (credit) or negative (debit)
    balance: integer("balance").notNull(), // Balance after the operation
    action: text("action").notNull(), // Action type: PURCHASE, IMAGE_PROCESS, SEO_BOOST, etc.
    description: text("description"), // Detailed description
    createdAt: integer("createdAt", { mode: "timestamp_ms" }).default(
      sql`(strftime('%s','now') * 1000)`
    )
  },
  (table) => ({
    userIdIdx: index("flexibleCreditLog_userId_idx").on(table.userId)
  })
);

// Define flexible credits relations
export const flexibleCreditsRelations = relations(
  flexibleCredits,
  ({ one, many }) => ({
    user: one(users, {
      fields: [flexibleCredits.userId],
      references: [users.id]
    }),
    logs: many(flexibleCreditLogs)
  })
);

export const flexibleCreditLogsRelations = relations(
  flexibleCreditLogs,
  ({ one }) => ({
    user: one(users, {
      fields: [flexibleCreditLogs.userId],
      references: [users.id]
    }),
    flexibleCredit: one(flexibleCredits, {
      fields: [flexibleCreditLogs.userId],
      references: [flexibleCredits.userId]
    })
  })
);
