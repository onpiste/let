import { env } from "@/env.mjs";
import {
  API_TYPE_TO_PLAN_NAME,
  getPlanTotalCost,
  PLAN_NAME_TO_API_TYPE,
  PLAN_PRICING_CENTS,
  PLAN_TOKEN_LIMITS,
  type PlanApiType,
  type PlanDisplayName
} from "@/features/premium/config/pricing.config";
import { users } from "@/server/db/schema/auth";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import Stripe from "stripe";

// Plan configuration
// Note: monthlyCredits values are in tokens (not credits)
// UI components use getTokenLimitForPlan() to get the correct limit
const PLAN_CONFIG = {
  FREE: {
    monthlyCredits: PLAN_TOKEN_LIMITS.Free, // 1M tokens
    price: PLAN_PRICING_CENTS.Free.monthly
  },
  PRO: {
    monthlyCredits: PLAN_TOKEN_LIMITS.Pro, // 10M tokens
    price: PLAN_PRICING_CENTS.Pro.monthly
  },
  MAX: {
    monthlyCredits: PLAN_TOKEN_LIMITS.Max, // 30M tokens
    price: PLAN_PRICING_CENTS.Max.monthly
  }
} as const;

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
 * Cancel user's subscription
 */
export async function cancelSubscription({
  userId,
  db
}: {
  userId: string;
  db: any;
}) {
  try {
    // Ensure userId is valid
    if (!userId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid user ID"
      });
    }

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

    // Check if user has active subscription
    if (!user.stripeSubscriptionId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "No active subscription found"
      });
    }

    // Call Stripe API to mark subscription for cancellation at period end
    await stripe.subscriptions.update(user.stripeSubscriptionId, {
      cancel_at_period_end: true
    });

    // Update user's subscription status to canceled
    // Re-confirm userId is valid (although checked earlier, for type safety)
    if (!userId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid user ID"
      });
    }

    await db
      .update(users)
      .set({
        subscriptionStatus: "canceled",
        updatedAt: new Date()
      })
      .where(eq(users.id, userId));

    return {
      success: true,
      message:
        "Subscription will be canceled at the end of the current billing period"
    };
  } catch (error) {
    console.error("Error canceling subscription:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error canceling subscription: ${(error as Error).message}`
    });
  }
}

/**
 * Create subscription checkout session
 */

export async function createSubscription({
  userId,
  plan,
  period,
  hostName = env.HOST_NAME,
  db
}: {
  userId: string;
  plan: PlanApiType;
  period: "monthly" | "yearly";
  hostName?: string;
  db?: any;
}) {
  // Get price ID based on plan type and period
  const priceIds = {
    pro: {
      monthly: env.PRO_MONTHLY_PRICE_ID,
      yearly: env.PRO_YEARLY_PRICE_ID
    },
    max: {
      monthly: env.MAX_MONTHLY_PRICE_ID,
      yearly: env.MAX_YEARLY_PRICE_ID
    }
  };

  const priceId = priceIds[plan][period];

  // Get user information to access stripeCustomerId
  let stripeCustomerId = "";
  if (db) {
    const userResults = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (userResults[0]) {
      stripeCustomerId = userResults[0].stripeCustomerId || "";
    }
  }

  // Create Stripe checkout session
  const session = await stripe.checkout.sessions.create({
    mode: "subscription", // Subscription mode
    payment_method_types: ["card"],
    metadata: {
      userId: userId,
      plan: plan,
      period: period,
      shouldResetCredits: "true", // Indicates that credits should also be reset on first subscription
      stripeCustomerId: stripeCustomerId // Add user's Stripe customer ID
    },
    line_items: [
      {
        price: priceId,
        quantity: 1
      }
    ],
    // Success and cancel URLs - use helper function to ensure correct protocol
    success_url: buildUrl(hostName, "/dashboard?subscription=success"),
    cancel_url: buildUrl(hostName, "/pricing")
  });

  return session;
}

/**
 * Create embedded subscription checkout session
 */
export async function createEmbeddedSubscription({
  userId,
  plan,
  period,
  returnContext,
  db
}: {
  userId: string;
  plan: PlanApiType;
  period: "monthly" | "yearly";
  returnContext?: string; // Can be used to save context information, such as source page or status
  db?: any; // Add database parameter
}) {
  // Get price ID based on plan type and period
  const priceIds = {
    pro: {
      monthly: env.PRO_MONTHLY_PRICE_ID,
      yearly: env.PRO_YEARLY_PRICE_ID
    },
    max: {
      monthly: env.MAX_MONTHLY_PRICE_ID,
      yearly: env.MAX_YEARLY_PRICE_ID
    }
  };

  const priceId = priceIds[plan][period];

  // Get user information to access stripeCustomerId
  let stripeCustomerId = "";
  if (db) {
    const userResults = await db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (userResults[0]) {
      stripeCustomerId = userResults[0].stripeCustomerId || "";
    }
  }

  // Create embedded Stripe checkout session
  const session = await stripe.checkout.sessions.create({
    mode: "subscription", // Subscription mode
    payment_method_types: ["card"],
    metadata: {
      userId: userId,
      plan: plan,
      period: period,
      returnContext: returnContext || "", // Save context information
      shouldResetCredits: "true", // Indicates that credits should also be reset on first subscription
      stripeCustomerId: stripeCustomerId // Add user's Stripe customer ID
    },
    line_items: [
      {
        price: priceId,
        quantity: 1
      }
    ],
    ui_mode: "embedded" as any, // Key parameter: use embedded mode (supports EmbeddedCheckout component)
    // Add necessary embedded checkout configuration
    custom_text: {
      submit: {
        message: "We will protect your payment information"
      }
    },
    // Only redirect when necessary (such as using payment methods that require redirection)
    redirect_on_completion: "if_required",
    // For payment methods that require redirection, return to user settings page - use helper function to ensure correct protocol
    return_url: buildUrl(env.HOST_NAME, "/settings/billing")
  });

  // Return client secret and session ID
  return {
    clientSecret: session.client_secret,
    sessionId: session.id
  };
}

/**
 * Upgrade user subscription
 */
export async function upgradeSubscription({
  userId,
  newPlan,
  newPeriod,
  db,
  hostName = env.HOST_NAME
}: {
  userId: string;
  newPlan: PlanApiType;
  newPeriod: "monthly" | "yearly";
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

    // Ensure user has active subscription
    if (!user.stripeSubscriptionId || user.subscriptionStatus !== "active") {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "No active subscription found for upgrade"
      });
    }

    // Get current subscription details
    const currentSubscription = await stripe.subscriptions.retrieve(
      user.stripeSubscriptionId
    );

    // Get current plan type and period
    const currentPlanType =
      (user.planType?.toLowerCase() as PlanApiType) || "free";
    const currentPeriod =
      currentSubscription.items.data[0]?.plan.interval === "year"
        ? "yearly"
        : "monthly";

    // Calculate current plan's total payment amount
    let currentPlanCost = 0;
    if (currentPlanType === PLAN_NAME_TO_API_TYPE.Pro) {
      currentPlanCost = getPlanTotalCost("Pro", currentPeriod);
    } else if (currentPlanType === PLAN_NAME_TO_API_TYPE.Max) {
      currentPlanCost = getPlanTotalCost("Max", currentPeriod);
    }

    // Calculate new plan's total payment amount
    let newPlanCost = 0;
    const newPlanDisplayName = API_TYPE_TO_PLAN_NAME[
      newPlan
    ] as PlanDisplayName;
    if (newPlanDisplayName) {
      newPlanCost = getPlanTotalCost(newPlanDisplayName, newPeriod);
    }

    // Validate if it's a valid upgrade path - based on total payment amount
    // If new plan's total payment amount is greater than current plan, consider it an upgrade
    const isValidUpgrade = newPlanCost > currentPlanCost;

    if (!isValidUpgrade) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid upgrade path"
      });
    }

    // Get price ID based on plan type and period
    const priceIds = {
      pro: {
        monthly: env.PRO_MONTHLY_PRICE_ID,
        yearly: env.PRO_YEARLY_PRICE_ID
      },
      max: {
        monthly: env.MAX_MONTHLY_PRICE_ID,
        yearly: env.MAX_YEARLY_PRICE_ID
      }
    };

    const newPriceId = priceIds[newPlan][newPeriod];

    // Calculate discount for unused credits
    let discounts: Array<{ coupon: string }> | undefined;

    // Get current plan's monthly credits and used credits
    const monthlyCredits = user.monthlyCredits || 0;
    const usedCredits = user.usedCredits || 0;

    // Calculate unused credits
    const unusedCredits = Math.max(0, monthlyCredits - usedCredits);

    // If it's a valid upgrade path and there are unused credits, calculate their actual value and create a coupon
    if (isValidUpgrade && unusedCredits > 0) {
      // Calculate old plan's total credits
      let totalCredits = 0;
      // Calculate old plan's cost (in USD)
      let planCost = 0;

      if (currentPlanType === PLAN_NAME_TO_API_TYPE.Pro) {
        if (currentPeriod === "monthly") {
          // Pro monthly plan
          totalCredits = PLAN_TOKEN_LIMITS.Pro;
          planCost = getPlanTotalCost("Pro", "monthly");
        } else {
          // yearly
          // Pro yearly plan
          totalCredits = PLAN_TOKEN_LIMITS.Pro * 12; // Yearly plan's total credits is 12 times the monthly
          planCost = getPlanTotalCost("Pro", "yearly");
        }
      } else if (currentPlanType === PLAN_NAME_TO_API_TYPE.Max) {
        if (currentPeriod === "monthly") {
          // Max monthly plan
          totalCredits = PLAN_TOKEN_LIMITS.Max;
          planCost = getPlanTotalCost("Max", "monthly");
        } else {
          // yearly
          // Max yearly plan
          totalCredits = PLAN_TOKEN_LIMITS.Max * 12; // Yearly plan's total credits is 12 times the monthly
          planCost = getPlanTotalCost("Max", "yearly");
        }
      }

      // Calculate unused credit ratio
      const unusedCreditRatio = (totalCredits - usedCredits) / totalCredits;

      // Use new formula to calculate discount amount: discount amount = old plan's cost * (old plan's total credits - old plan's used credits) / old plan's total credits
      const unusedCreditValue = planCost * unusedCreditRatio;

      // Round to integer cents, convert to cents (Stripe requires minimum currency unit)
      const amountOff = Math.round(unusedCreditValue * 100);

      // If discount amount is greater than 0, create a fixed amount coupon
      if (amountOff > 0) {
        // Create a one-time coupon with fixed amount discount
        const coupon = await stripe.coupons.create({
          amount_off: amountOff,
          currency: "usd",
          duration: "once",
          name: `Unused credits ($${(amountOff / 100).toFixed(2)})`
        });

        discounts = [
          {
            coupon: coupon.id
          }
        ];
      } else {
      }
    } else {
    }

    // Create Stripe checkout session
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      customer: user.stripeCustomerId || undefined,
      metadata: {
        userId: userId,
        upgradeFrom: currentPlanType,
        upgradeFromPeriod: currentPeriod,
        newPlan: newPlan,
        newPeriod: newPeriod,
        isUpgrade: "true",
        shouldResetCredits: "true" // Indicates that used credits should be reset on upgrade
      },
      line_items: [
        {
          price: newPriceId,
          quantity: 1
        }
      ],
      // Apply discounts (if any)
      discounts: discounts,
      subscription_data: {
        // Set current subscription to cancel after new subscription is created
        // This ensures the user is not charged twice
        metadata: {
          previous_subscription: user.stripeSubscriptionId
        }
      },
      // Success and cancel URLs - use helper function to ensure correct protocol
      success_url: buildUrl(hostName, "/dashboard?upgrade=success"),
      cancel_url: buildUrl(hostName, "/pricing")
    });

    return session;
  } catch (error) {
    console.error("Subscription upgrade error:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error upgrading subscription: ${(error as Error).message}`
    });
  }
}

/**
 * Update user plan from Webhook
 */
export async function updateUserPlanFromWebhook({
  userId,
  plan,
  period,
  planStartDate,
  planEndDate,
  shouldResetCredits,
  stripeCustomerId,
  stripeSubscriptionId,
  db
}: {
  userId: string;
  plan: string;
  period: string;
  planStartDate: number;
  planEndDate: number;
  shouldResetCredits?: string; // Changed to accept string
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  db: any;
}) {
  try {
    // Ensure plan is a valid value
    const planTypeValue = plan.toUpperCase() as keyof typeof PLAN_CONFIG;

    // Get plan data from configuration
    const planData = PLAN_CONFIG[planTypeValue];
    if (!planData) {
      throw new Error(`Plan not found: ${planTypeValue}`);
    }

    // Prepare to update user data
    const updateData: Record<string, any> = {
      planType: planTypeValue,
      monthlyCredits: planData.monthlyCredits,
      planStartDate: new Date(planStartDate),
      planEndDate: new Date(planEndDate),
      updatedAt: new Date(),
      // Set subscription status to active
      subscriptionStatus: "active"
    };

    // If Stripe ID is provided, update
    if (stripeCustomerId) {
      updateData.stripeCustomerId = stripeCustomerId;
    }

    // If Stripe subscription ID is provided, update
    if (stripeSubscriptionId) {
      updateData.stripeSubscriptionId = stripeSubscriptionId;
    }

    // If it's renewal and credits need to be reset
    if (shouldResetCredits === "true") {
      // Use string comparison
      updateData.usedCredits = 0;

      // Import credit log table
      const { creditLogs } = await import("@/server/db/schema/premium");

      // Create credit reset record
      await db.insert(creditLogs).values({
        userId: userId,
        amount: planData.monthlyCredits,
        balance: planData.monthlyCredits,
        action: "SUBSCRIPTION_RENEWED",
        description: `Credits reset for ${planTypeValue} plan renewal`
      });
    }

    // Update user information
    await db.update(users).set(updateData).where(eq(users.id, userId));

    return { success: true, message: "User plan updated successfully" };
  } catch (error) {
    console.error("Error updating user plan:", error);
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: `Error updating user plan: ${(error as Error).message}`
    });
  }
}

/**
 * Ensure user ID is added to Stripe customer's metadata
 * This is the most reliable method because customer ID remains unchanged during subscription changes
 */
export async function ensureCustomerMetadata({
  userId,
  stripeCustomerId
}: {
  userId: string;
  stripeCustomerId: string;
}) {
  if (!stripeCustomerId) {
    return;
  }

  try {
    // Get customer information
    const customer = await stripe.customers.retrieve(stripeCustomerId);

    // Check if userId metadata already exists
    if (customer && !customer.deleted && !customer.metadata?.userId) {
      // Update customer metadata
      await stripe.customers.update(stripeCustomerId, {
        metadata: {
          ...customer.metadata,
          userId: userId
        }
      });
    }
  } catch (error) {
    console.error(
      `Error updating customer metadata: ${error instanceof Error ? error.message : String(error)}`
    );
    // Do not throw error because this is an enhancement feature and should not affect the main process
  }
}
