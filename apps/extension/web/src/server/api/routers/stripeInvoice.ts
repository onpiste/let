import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";

/**
 * Save invoice to database
 */
export async function saveInvoice({
  userId,
  stripeInvoiceId,
  stripeSubscriptionId,
  amount,
  currency = "usd",
  status,
  billingReason,
  periodStart,
  periodEnd,
  paymentMethod,
  invoiceUrl,
  invoicePdf,
  metadata,
  db
}: {
  userId: string;
  stripeInvoiceId: string;
  stripeSubscriptionId?: string;
  amount: number;
  currency?: string;
  status: string;
  billingReason?: string;
  periodStart?: number;
  periodEnd?: number;
  paymentMethod?: string;
  invoiceUrl?: string;
  invoicePdf?: string;
  metadata?: string;
  db: any;
}) {
  try {
    // Import invoice table
    const { invoices } = await import("@/server/db/schema/premium");

    // Check if invoice already exists
    const existingInvoice = await db
      .select()
      .from(invoices)
      .where(eq(invoices.stripeInvoiceId, stripeInvoiceId))
      .then((rows: any[]) => rows[0]);

    if (existingInvoice) {
      return {
        success: true,
        message: "Invoice already exists",
        id: existingInvoice.id
      };
    }

    // Create new invoice record
    await db.insert(invoices).values({
      userId: userId,
      stripeInvoiceId: stripeInvoiceId,
      stripeSubscriptionId: stripeSubscriptionId,
      amount: amount,
      currency: currency,
      status: status,
      billingReason: billingReason,
      periodStart: periodStart ? new Date(periodStart) : undefined,
      periodEnd: periodEnd ? new Date(periodEnd) : undefined,
      paymentMethod: paymentMethod,
      invoiceUrl: invoiceUrl,
      invoicePdf: invoicePdf,
      metadata: metadata
    });

    return { success: true, message: "Invoice saved successfully" };
  } catch (error) {
    console.error("Error saving invoice:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error saving invoice: ${error instanceof Error ? error.message : String(error)}`
    });
  }
}

/**
 * Get user's invoice records
 */
export async function getUserInvoices({
  userId,
  db
}: {
  userId: string;
  db: any;
}) {
  try {
    // Import invoice table
    const { invoices } = await import("@/server/db/schema/premium");

    // Query all user's invoice records, ordered by creation time descending
    const userInvoices = await db
      .select()
      .from(invoices)
      .where(eq(invoices.userId, userId))
      .orderBy(desc(invoices.createdAt));

    return userInvoices;
  } catch (error) {
    console.error("Error fetching user invoices:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error fetching invoices: ${error instanceof Error ? error.message : String(error)}`
    });
  }
}
