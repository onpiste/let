import { env } from "@/env.mjs";
import type { AppRouter } from "@/server/api/root";
import { ensureCustomerMetadata } from "@/server/api/routers/stripeSubscription";
import { getRequestDB } from "@/server/db";
import { users } from "@/server/db/schema/auth";
import { invoices } from "@/server/db/schema/premium";
import { createTRPCProxyClient, httpBatchLink } from "@trpc/client";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import superjson from "superjson";

import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: "2025-02-24.acacia"
});

// Create tRPC client
const createTRPCClient = () => {
  // Build correct URL (ensure using https)
  let url: string;
  if (
    env.HOST_NAME.startsWith("http://") ||
    env.HOST_NAME.startsWith("https://")
  ) {
    url = `${env.HOST_NAME}/api/trpc`;
  } else {
    // Production uses https, development uses http
    const protocol = env.NODE_ENV === "production" ? "https://" : "http://";
    url = `${protocol}${env.HOST_NAME}/api/trpc`;
  }

  return createTRPCProxyClient<AppRouter>({
    links: [
      httpBatchLink({
        url,
        fetch(url, options) {
          return fetch(url, {
            ...options,
            // Ensure mutations use POST method
            method: options?.method || "POST"
          });
        }
      })
    ],
    transformer: superjson
  });
};

export async function POST(req: NextRequest) {
  const body = await req.text();

  const stripeSignature = (await headers()).get("stripe-signature");
  if (!stripeSignature) {
    console.error("[Webhook] No stripe signature found");
    return NextResponse.json(
      { error: "No stripe signature found" },
      { status: 400 }
    );
  }

  let event: Stripe.Event;

  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      stripeSignature,
      env.STRIPE_WEBHOOK_SECRET
    );
  } catch (err) {
    const error = err as Error;
    console.error(`[Webhook] Signature verification failed: ${error.message}`);
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const db = await getRequestDB();

  // Handle invoice payment success event (handle subscription auto-renewal)
  if (event.type === "invoice.payment_succeeded") {
    const invoice = event.data.object;

    // Save invoice record (both initial subscription and renewal)
    try {
      // Get subscription details
      let userId = "";
      let subscription: Stripe.Subscription | null = null;

      // If there's a subscription ID, try to get information from the subscription
      if (invoice.subscription) {
        try {
          subscription = await stripe.subscriptions.retrieve(
            invoice.subscription as string
          );

          // 1. First look for user ID in customer metadata
          if (subscription.customer) {
            const customer = await stripe.customers.retrieve(
              subscription.customer as string
            );
            if (!customer.deleted && customer.metadata?.userId) {
              userId = customer.metadata.userId;
            }
          }

          // 2. If not found, try to find from database by customer ID
          if (!userId && subscription.customer) {
            const userByCustomer = await db
              .select()
              .from(users)
              .where(
                eq(users.stripeCustomerId, subscription.customer as string)
              )
              .then((rows: any[]) => rows[0]);

            if (userByCustomer) {
              userId = userByCustomer.id;
            }
          }

          // 3. If still not found, try to find from database by subscription ID
          if (!userId) {
            const userBySubscription = await db
              .select()
              .from(users)
              .where(
                eq(users.stripeSubscriptionId, invoice.subscription as string)
              )
              .then((rows: any[]) => rows[0]);

            if (userBySubscription) {
              userId = userBySubscription.id;
            }
          }

          // 4. Finally try to find previously upgraded user records
          if (!userId) {
            // Find possible user through invoice records
            const invoiceRecords = await db
              .select()
              .from(invoices)
              .where(
                eq(
                  invoices.stripeSubscriptionId,
                  invoice.subscription as string
                )
              )
              .then((rows: any[]) => rows);

            if (invoiceRecords.length > 0) {
              userId = invoiceRecords[0].userId;
            }
          }

          // If all attempts failed, record detailed diagnostic information
          if (!userId) {
            console.error(
              `Failed to find user for subscription ${invoice.subscription}. Diagnostic info:`,
              {
                subscriptionId: invoice.subscription,
                customerId: subscription.customer,
                metadata: subscription.metadata,
                invoiceId: invoice.id
              }
            );
            return NextResponse.json({
              status: "warning",
              message:
                "Could not find user for this subscription, but continuing to process other events"
            });
          }
        } catch (error) {
          console.error(
            `Error retrieving subscription ${invoice.subscription}:`,
            error
          );
          // Even if subscription retrieval fails, still try to find user through invoice information
        }
      }

      // If all previous attempts failed, try to find from invoice customer ID
      if (!userId && invoice.customer) {
        const userByInvoiceCustomer = await db
          .select()
          .from(users)
          .where(eq(users.stripeCustomerId, invoice.customer as string))
          .then((rows: any[]) => rows[0]);

        if (userByInvoiceCustomer) {
          userId = userByInvoiceCustomer.id;
        }
      }

      // If user is finally found, save invoice record
      if (userId) {
        // Create tRPC client
        const trpc = createTRPCClient();

        // Ensure customer metadata contains userId
        if (subscription?.customer) {
          await ensureCustomerMetadata({
            userId,
            stripeCustomerId: subscription.customer as string
          });
        }

        // Save invoice record
        await trpc.payment.saveInvoice.mutate({
          userId,
          stripeInvoiceId: invoice.id,
          stripeSubscriptionId: invoice.subscription
            ? String(invoice.subscription)
            : undefined,
          amount: invoice.total,
          currency: invoice.currency || "usd",
          status: invoice.status || "unknown",
          billingReason: invoice.billing_reason || undefined,
          periodStart: invoice.period_start
            ? invoice.period_start * 1000
            : undefined,
          periodEnd: invoice.period_end ? invoice.period_end * 1000 : undefined,
          paymentMethod: invoice.payment_intent
            ? String(invoice.payment_intent)
            : undefined,
          invoiceUrl: invoice.hosted_invoice_url || undefined,
          invoicePdf: invoice.invoice_pdf || undefined,
          metadata: invoice.metadata
            ? JSON.stringify(invoice.metadata)
            : undefined
        });
      }

      // If it's subscription renewal, handle renewal logic
      if (
        invoice.billing_reason === "subscription_cycle" &&
        invoice.subscription
      ) {
        try {
          // Get subscription details
          const subscription = await stripe.subscriptions.retrieve(
            invoice.subscription as string
          );

          let userId = "";

          // 1. First look for user ID in customer metadata
          if (subscription.customer) {
            const customer = await stripe.customers.retrieve(
              subscription.customer as string
            );
            if (!customer.deleted && customer.metadata?.userId) {
              userId = customer.metadata.userId;
            }
          }

          if (!userId) {
            console.error(
              `No userId found in customer metadata for subscription: ${subscription.id}`
            );
            return NextResponse.json(
              { error: "No userId found in customer metadata" },
              { status: 400 }
            );
          }

          // Find user
          const user = await db
            .select()
            .from(users)
            .where(eq(users.id, userId))
            .then((rows: any[]) => rows[0]);

          if (!user) {
            console.error(`User not found for userId: ${userId}`);
            return NextResponse.json(
              { error: "User not found" },
              { status: 404 }
            );
          }

          // Determine plan type and period
          const isYearly =
            subscription.items.data[0]?.price.recurring?.interval === "year";
          const period = isYearly ? "YEARLY" : "MONTHLY";

          // Calculate new end date
          const now = Date.now();
          let planEndDate: number;

          if (period === "MONTHLY") {
            const endDate = new Date(now);
            endDate.setMonth(endDate.getMonth() + 1);
            planEndDate = endDate.getTime();
          } else {
            const endDate = new Date(now);
            endDate.setFullYear(endDate.getFullYear() + 1);
            planEndDate = endDate.getTime();
          }

          // Create tRPC client and update user plan
          const trpc = createTRPCClient();
          await trpc.payment.updateUserPlanFromWebhook.mutate({
            userId: user.id,
            plan: user.planType, // Keep same plan, only update date and reset credits
            period,
            planStartDate: now,
            planEndDate,
            shouldResetCredits: "true" // Convert boolean to string
          });

          return NextResponse.json({ success: true });
        } catch (error) {
          console.error("Error processing subscription renewal:", error);
          return NextResponse.json(
            { error: "Failed to process subscription renewal" },
            { status: 500 }
          );
        }
      }
    } catch (error) {
      console.error("Error processing invoice payment:", error);
      return NextResponse.json(
        { error: "Failed to process invoice payment" },
        { status: 500 }
      );
    }
  }

  // Handle checkout session completed event
  if (event.type === "checkout.session.completed") {
    const session = event.data.object;

    // Ensure metadata exists
    if (!session.metadata) {
      console.error("[Webhook] No metadata found in session:", session.id);
      return NextResponse.json({ error: "No metadata found" }, { status: 400 });
    }

    // Extract metadata
    const metadata = session.metadata as {
      userId: string;
      plan?: string;
      period?: string;
      isUpgrade?: string;
      upgradeFrom?: string;
      upgradeFromPeriod?: string;
      newPlan?: string;
      newPeriod?: string;
      shouldResetCredits?: string;
    };

    const userId = metadata.userId;
    // If it's an upgrade, use newPlan and newPeriod, otherwise use plan and period
    const isUpgrade = metadata.isUpgrade === "true";
    const plan = isUpgrade ? metadata.newPlan || "pro" : metadata.plan || "pro";
    const period = isUpgrade
      ? metadata.newPeriod || "monthly"
      : metadata.period || "monthly";

    if (isUpgrade) {
    }

    // If it's subscription payment
    if (session.mode === "subscription" && userId && plan) {
      try {
        // Calculate plan end time
        const now = new Date();
        const planStartDate = now.getTime();
        let planEndDate: number;

        if (period === "monthly") {
          // One month later
          const endDate = new Date(now);
          endDate.setMonth(endDate.getMonth() + 1);
          planEndDate = endDate.getTime();
        } else {
          // One year later
          const endDate = new Date(now);
          endDate.setFullYear(endDate.getFullYear() + 1);
          planEndDate = endDate.getTime();
        }

        try {
          // Create tRPC client
          const trpc = createTRPCClient();

          // Check if used credits need to be reset
          const shouldResetCredits = metadata.shouldResetCredits === "true";

          // Call tRPC endpoint to update user plan
          const params = {
            userId,
            plan,
            period,
            planStartDate,
            planEndDate,
            shouldResetCredits: String(shouldResetCredits), // Convert boolean to string
            stripeCustomerId: session.customer
              ? String(session.customer)
              : undefined,
            stripeSubscriptionId: session.subscription
              ? String(session.subscription)
              : undefined
          };

          // CRITICAL: Do NOT use .catch() here - let errors propagate to outer try-catch
          await trpc.payment.updateUserPlanFromWebhook.mutate(params);

          // If it's an upgrade subscription, need to handle cancellation of old subscription
          if (isUpgrade && session.subscription) {
            try {
              // Get new subscription details
              const newSubscription = await stripe.subscriptions.retrieve(
                String(session.subscription)
              );

              // Check if there's a previous subscription ID in metadata
              if (newSubscription.metadata?.previous_subscription) {
                const previousSubscriptionId =
                  newSubscription.metadata.previous_subscription;

                // Cancel old subscription (cancel immediately, since new subscription is already active)
                await stripe.subscriptions.cancel(previousSubscriptionId, {
                  invoice_now: false, // Don't generate new invoice
                  prorate: false // Don't refund proportionally
                });

                // Update user's subscription status
                await trpc.payment.updateSubscriptionStatus.mutate({
                  stripeSubscriptionId: previousSubscriptionId,
                  status: "expired" // Mark as expired directly, since already upgraded to new subscription
                });
              }
            } catch (error) {
              // Canceling old subscription failure should not affect new subscription processing
              console.error(
                `Error canceling previous subscription: ${error instanceof Error ? error.message : String(error)}`
              );
            }
          }

          return NextResponse.json({ success: true });
        } catch (trpcError) {
          const errorMessage =
            trpcError instanceof Error ? trpcError.message : String(trpcError);
          console.error(`Error calling tRPC endpoint: ${errorMessage}`);
          return NextResponse.json(
            { error: `Error updating user plan: ${errorMessage}` },
            { status: 500 }
          );
        }
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        console.error(`Error updating user plan: ${errorMessage}`);
        console.error(
          "Error stack:",
          error instanceof Error ? error.stack : "No stack trace"
        );
        return NextResponse.json(
          { error: `Failed to update user plan: ${errorMessage}` },
          { status: 500 }
        );
      }
    }

    // If it's a one-time payment (purchase flexible credits)
    if (session.mode === "payment") {
      try {
        // Get user ID and credits per unit from metadata
        const paymentMetadata = session.metadata as {
          userId?: string;
          pointsPerUnit?: string;
          planType?: string;
        };
        const userId = paymentMetadata.userId;

        if (!userId) {
          console.error("No user ID found in session metadata");
          return NextResponse.json(
            { error: "No user ID found in session metadata" },
            { status: 400 }
          );
        }

        // Get credits per unit
        const pointsPerUnit = paymentMetadata.pointsPerUnit
          ? Number.parseInt(paymentMetadata.pointsPerUnit, 10)
          : paymentMetadata.planType === PLAN_TYPES.PRO
            ? 100
            : 50;

        // Get actual purchased quantity
        const lineItems = await stripe.checkout.sessions.listLineItems(
          session.id
        );
        const quantity = lineItems.data[0]?.quantity || 1;

        // Calculate total credits amount
        const totalCredits = quantity * pointsPerUnit;

        // Create tRPC client
        const trpc = createTRPCClient();

        // Add flexible credits to user account
        await trpc.payment.addFlexibleCredits.mutate({
          userId,
          creditsAmount: totalCredits,
          description: `Purchased ${quantity} × ${pointsPerUnit} = ${totalCredits} flexible credits`
        });

        // Get payment session details, including invoice information
        if (session.payment_intent) {
          try {
            // Get payment intent details
            // const paymentIntent = await stripe.paymentIntents.retrieve(
            //   session.payment_intent as string,
            // );

            // Get receipt URL (for download)
            // Note: One-time payment generates receipt instead of invoice
            const charges = await stripe.charges.list({
              payment_intent: session.payment_intent as string
            });

            // Get receipt URL (if available) - convert null to undefined
            const receiptUrl = charges.data[0]?.receipt_url || undefined;

            // Create invoice record - due to Stripe API limitations, we create record directly instead of querying associated invoice
            // Note: Stripe's checkout sessions don't directly link to invoices unless it's a subscription

            // Save invoice record
            await trpc.payment.saveInvoice.mutate({
              userId,
              stripeInvoiceId: `fc_${session.id}`, // Use session ID as part of invoice ID
              stripeSubscriptionId: undefined, // Flexible credits purchase doesn't link to subscription
              amount: session.amount_total || 0,
              currency: session.currency || "usd",
              status: "paid",
              billingReason: "flexible_credits_purchase",
              paymentMethod: session.payment_intent
                ? String(session.payment_intent)
                : undefined,
              invoiceUrl:
                charges.data[0]?.receipt_url ||
                session.success_url ||
                undefined, // Use receipt URL as invoice URL
              invoicePdf: receiptUrl, // Use receipt URL as invoice PDF download link
              metadata: JSON.stringify({
                ...session.metadata,
                type: "flexible_credits_purchase",
                quantity: quantity.toString(),
                pointsPerUnit: pointsPerUnit.toString(),
                totalCredits: totalCredits.toString(),
                paymentIntentId: session.payment_intent as string
              })
            });
          } catch (invoiceError) {
            // Invoice processing error should not affect credit addition
            console.error(
              `Error processing invoice for flexible credits: ${invoiceError instanceof Error ? invoiceError.message : String(invoiceError)}`
            );
          }
        }

        return NextResponse.json({ success: true });
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        console.error(
          `Error processing flexible credits purchase: ${errorMessage}`
        );
        return NextResponse.json(
          { error: `Failed to process credits purchase: ${errorMessage}` },
          { status: 500 }
        );
      }
    }
  }

  // Handle subscription deletion event
  if (event.type === "customer.subscription.deleted") {
    const subscription = event.data.object;

    try {
      // Find corresponding user
      const trpc = createTRPCClient();
      await trpc.payment.updateSubscriptionStatus.mutate({
        stripeSubscriptionId: subscription.id,
        status: "expired" // Subscription has completely ended, set to expired
      });
      return NextResponse.json({ success: true });
    } catch (error) {
      console.error("Error processing subscription deletion:", error);
      return NextResponse.json(
        { error: "Failed to process subscription deletion" },
        { status: 500 }
      );
    }
  }

  // Handle subscription update event
  if (event.type === "customer.subscription.updated") {
    const subscription = event.data.object;

    // Check if cancel_at_period_end is set
    if (subscription.cancel_at_period_end) {
      try {
        const trpc = createTRPCClient();
        await trpc.payment.updateSubscriptionStatus.mutate({
          stripeSubscriptionId: subscription.id,
          status: "canceled" // Subscription will be canceled at the end of current period
        });
        return NextResponse.json({ success: true });
      } catch (error) {
        console.error(
          `[Webhook] Error processing subscription update (cancellation):`,
          {
            subscriptionId: subscription.id,
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined
          }
        );
        return NextResponse.json(
          { error: "Failed to process subscription update" },
          { status: 500 }
        );
      }
    } else if (
      subscription.status === "active" &&
      !subscription.cancel_at_period_end
    ) {
      // Subscription is active and cancellation is not set
      // Possibly user canceled previous cancellation request
      try {
        const trpc = createTRPCClient();
        await trpc.payment.updateSubscriptionStatus.mutate({
          stripeSubscriptionId: subscription.id,
          status: "active" // Subscription becomes active again
        });
        return NextResponse.json({ success: true });
      } catch (error) {
        console.error(
          `[Webhook] Error processing subscription update (reactivation):`,
          {
            subscriptionId: subscription.id,
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined
          }
        );
        return NextResponse.json(
          { error: "Failed to process subscription update" },
          { status: 500 }
        );
      }
    }
  }
  return NextResponse.json({ received: true });
}
