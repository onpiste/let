import { env } from "@/env.mjs";
import { users } from "@/server/db/schema/auth";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import Stripe from "stripe";

import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

// Initialize Stripe
const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: "2025-02-24.acacia"
});

/**
 * Build complete URL, ensuring https in production and http in development
 */
function buildUrl(hostName: string, path: string): string {
  // If protocol is already included, use it directly
  if (hostName.startsWith("http://") || hostName.startsWith("https://")) {
    return `${hostName}${path}`;
  }
  // Determine protocol based on environment
  const protocol = env.NODE_ENV === "production" ? "https://" : "http://";
  return `${protocol}${hostName}${path}`;
}

/**
 * Creates a Stripe checkout session for purchasing flexible credits
 */
export async function createFlexibleCreditsCheckout({
  userId,
  creditsAmount,
  db,
  hostName = env.HOST_NAME
}: {
  userId: string;
  creditsAmount: number;
  db: any;
  hostName?: string;
}) {
  try {
    // Get user information
    const userResults = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));

    const user = userResults[0];
    if (!user) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "User not found"
      });
    }

    // Check if user has Pro plan and valid subscription
    // BASIC is a legacy type, treat it as FREE
    if (user.planType !== PLAN_TYPES.PRO && user.planType !== PLAN_TYPES.MAX) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only Pro or Max plan users can purchase flexible credits"
      });
    }

    // Check if user has Stripe customer ID and subscription ID
    if (!user.stripeCustomerId || !user.stripeSubscriptionId) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message:
          "Only users with a subscription history can purchase flexible credits"
      });
    }

    // Note: Removed the check that subscription status must be "active"
    // Now allow "canceled" status Pro/Max users to purchase flexible credits

    // Determine credit price based on user's plan type
    let priceId = "";
    let creditsToAdd = creditsAmount;

    if (user.planType === PLAN_TYPES.PRO) {
      // Pro plan: $5.00/50 credits ($0.1 per credit)
      priceId = env.FLEXCREDIT_PRO_PRICE_ID;
      // If purchasing less than 50 credits, still charge for 50 credits
      if (creditsToAdd < 50) {
        creditsToAdd = 50;
      }
    } else if (user.planType === PLAN_TYPES.MAX) {
      // Max plan: $5.00/25 credits ($0.2 per credit)
      priceId = env.FLEXCREDIT_BASIC_PRICE_ID;
      // If purchasing less than 25 credits, still charge for 25 credits
      if (creditsToAdd < 25) {
        creditsToAdd = 25;
      }
    } else {
      // This should not happen due to the check above, but handle gracefully
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Invalid plan type for flexible credits purchase"
      });
    }

    // Use user's Stripe customer ID
    const stripeCustomerId = user.stripeCustomerId;

    // Number of credits per unit
    const pointsPerUnit = user.planType === PLAN_TYPES.PRO ? 50 : 25;

    // Create a one-time payment Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      payment_method_types: ["card"],
      line_items: [
        {
          price: priceId,
          quantity: 1, // Default quantity is 1
          adjustable_quantity: {
            enabled: true,
            minimum: 1,
            maximum: 10 // Allow purchasing up to 10 credit packages
          }
        }
      ],
      mode: "payment",
      // Use helper function to ensure correct protocol
      success_url: buildUrl(hostName, "/settings?tab=usage&success=true"),
      cancel_url: buildUrl(hostName, "/settings?tab=usage&canceled=true"),
      metadata: {
        userId: userId,
        pointsPerUnit: pointsPerUnit.toString(), // Store the number of credits per unit
        planType: user.planType
      }
    });

    return { url: session.url, sessionId: session.id };
  } catch (error) {
    console.error("Error creating flexible credits checkout:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error creating checkout session: ${(error as Error).message}`
    });
  }
}

/**
 * Adds flexible credits to a user's account
 */
export async function addFlexibleCredits({
  userId,
  creditsAmount,
  description,
  db
}: {
  userId: string;
  creditsAmount: number;
  description?: string;
  db: any;
}) {
  try {
    // Get user information
    const userResults = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));

    const user = userResults[0];
    if (!user) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "User not found"
      });
    }

    // Import flexible credits table
    const { flexibleCredits, flexibleCreditLogs } =
      await import("@/server/db/schema/premium");

    // Query user's flexible credit records
    const flexibleCreditResults = await db
      .select()
      .from(flexibleCredits)
      .where(eq(flexibleCredits.userId, userId));

    let currentAmount = 0;
    let flexibleCreditId = "";

    if (flexibleCreditResults.length > 0) {
      // If user already has flexible credit record, update it
      const flexibleCredit = flexibleCreditResults[0];
      // Ensure valid value
      currentAmount = flexibleCredit?.amount ?? 0;
      flexibleCreditId = flexibleCredit?.id ?? "";

      if (flexibleCreditId) {
        await db
          .update(flexibleCredits)
          .set({
            amount: currentAmount + creditsAmount,
            totalPurchased:
              (flexibleCreditResults[0]?.totalPurchased ?? 0) + creditsAmount,
            updatedAt: new Date()
          })
          .where(eq(flexibleCredits.id, flexibleCreditId));
      }
    } else {
      // If user does not have flexible credit record, create a new one
      const result = await db
        .insert(flexibleCredits)
        .values({
          userId: userId,
          amount: creditsAmount,
          totalPurchased: creditsAmount,
          totalUsed: 0
        })
        .returning();

      if (result.length > 0 && result[0]?.id) {
        flexibleCreditId = result[0].id;
      }
    }

    // Calculate new credit balance
    const newAmount = currentAmount + creditsAmount;

    // Record credit log
    await db.insert(flexibleCreditLogs).values({
      userId: userId,
      amount: creditsAmount,
      balance: newAmount,
      action: "PURCHASE",
      description: description || `Purchased ${creditsAmount} flexible credits`
    });

    return {
      success: true,
      newBalance: newAmount,
      message: `Added ${creditsAmount} flexible credits to user account`
    };
  } catch (error) {
    console.error("Error adding flexible credits:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error adding flexible credits: ${(error as Error).message}`
    });
  }
}
