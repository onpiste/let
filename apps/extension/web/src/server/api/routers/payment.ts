import { env } from "@/env.mjs";
import { users } from "@/server/db/schema/auth";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { z } from "zod";

import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

import { createTRPCRouter, protectedProcedure, publicProcedure } from "../trpc";

const config = {
  api: {
    bodyParser: false
  }
};

const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: "2025-02-24.acacia"
});

/**
 * Build a complete URL, ensuring https is used in production and http in development
 */
function buildUrl(hostName: string, path: string): string {
  // If the protocol is already included, use it directly
  if (hostName.startsWith("http://") || hostName.startsWith("https://")) {
    return `${hostName}${path}`;
  }
  // Determine protocol based on environment
  const protocol = env.NODE_ENV === "production" ? "https://" : "http://";
  return `${protocol}${hostName}${path}`;
}

export const paymentRouter = createTRPCRouter({
  // Cancel subscription endpoint
  // Update subscription status endpoint (for webhook use)
  // Create Stripe customer portal session
  createBillingPortalSession: protectedProcedure.mutation(async ({ ctx }) => {
    try {
      // Ensure user is logged in
      if (!ctx.session?.user) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to access billing portal"
        });
      }

      const userId = ctx.session.user.id;

      // Ensure userId is valid
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid user ID"
        });
      }

      // Get user information
      const userResults = await ctx.db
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

      // Ensure user has a Stripe customer ID
      if (!user.stripeCustomerId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No Stripe customer found for this user"
        });
      }

      // Create Stripe customer portal session
      const portalSession = await stripe.billingPortal.sessions.create({
        customer: user.stripeCustomerId,
        // Use helper function to ensure correct protocol
        return_url: buildUrl(env.HOST_NAME, "/settings?tab=billing")
      });

      // Return redirect URL
      return { url: portalSession.url };
    } catch (error) {
      console.error("Error creating billing portal session:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Error creating billing portal session: ${(error as Error).message}`
      });
    }
  }),

  updateSubscriptionStatus: publicProcedure
    .input(
      z.object({
        stripeSubscriptionId: z.string(),
        status: z.enum(["active", "canceled", "expired"])
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        // Find user by stripeSubscriptionId
        const userResults = await ctx.db
          .select()
          .from(users)
          .where(eq(users.stripeSubscriptionId, input.stripeSubscriptionId));

        const user = userResults[0];

        if (!user) {
          return {
            success: true,
            message: "Subscription status updated, but no associated user found"
          };
        }

        // Update user's subscription status
        await ctx.db
          .update(users)
          .set({
            subscriptionStatus: input.status,
            updatedAt: new Date()
          })
          .where(eq(users.id, user.id));

        // If subscription status is expired, reset user's plan to FREE
        if (input.status === "expired") {
          await ctx.db
            .update(users)
            .set({
              planType: PLAN_TYPES.FREE,
              monthlyCredits: 20, // Free plan credit count
              usedCredits: 0, // Reset used credits to avoid negative values
              updatedAt: new Date()
            })
            .where(eq(users.id, user.id));
        }
        return {
          success: true,
          message: `User subscription status updated to ${input.status}`
        };
      } catch (error) {
        console.error("[updateSubscriptionStatus] Error:", {
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
          input
        });
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Error updating subscription status: ${(error as Error).message}`
        });
      }
    }),

  cancelSubscription: protectedProcedure.mutation(async ({ ctx }) => {
    // Ensure session.user exists (should always exist in protectedProcedure)
    if (!ctx.session?.user) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: "You must be logged in to cancel a subscription"
      });
    }

    // Import subscription module
    const { cancelSubscription } = await import("./stripeSubscription");

    // Ensure userId exists and is a string
    const userId = ctx.session.user.id;
    if (!userId) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Invalid user ID"
      });
    }

    // Call the extracted function
    return await cancelSubscription({
      userId,
      db: ctx.db
    });
  }),

  createSubscription: protectedProcedure
    .input(
      z.object({
        plan: z.enum(["pro", "max"]),
        period: z.enum(["monthly", "yearly"])
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Ensure user is logged in
      if (!ctx.session?.user?.id) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to subscribe"
        });
      }

      // Import subscription module
      const { createSubscription } = await import("./stripeSubscription");

      // Ensure userId exists and is a string
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid user ID"
        });
      }

      // Call the extracted function with db parameter
      return await createSubscription({
        userId,
        plan: input.plan,
        period: input.period,
        db: ctx.db // Pass database context
      });
    }),

  // Create embedded subscription checkout session
  createEmbeddedSubscription: protectedProcedure
    .input(
      z.object({
        plan: z.enum(["pro", "max"]),
        period: z.enum(["monthly", "yearly"]),
        returnContext: z.string().optional()
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Ensure user is logged in
      if (!ctx.session?.user?.id) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to subscribe"
        });
      }

      // Import subscription module
      const { createEmbeddedSubscription } =
        await import("./stripeSubscription");

      // Ensure userId exists and is a string
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid user ID"
        });
      }

      try {
        // Call the extracted function
        const result = await createEmbeddedSubscription({
          userId,
          plan: input.plan,
          period: input.period,
          returnContext: input.returnContext,
          db: ctx.db // Pass database context
        });

        return result;
      } catch (error) {
        console.error("Error creating embedded subscription:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Error creating embedded subscription: ${(error as Error).message}`
        });
      }
    }),

  // Retrieve checkout session status
  getCheckoutSession: protectedProcedure
    .input(
      z.object({
        sessionId: z.string()
      })
    )
    .query(async ({ input }) => {
      try {
        const session = await stripe.checkout.sessions.retrieve(
          input.sessionId
        );
        return {
          status: session.status,
          customer: session.customer,
          paymentStatus: session.payment_status,
          metadata: session.metadata
        };
      } catch (error) {
        console.error("Error retrieving checkout session:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Error retrieving checkout session: ${(error as Error).message}`
        });
      }
    }),

  getStripeSession: publicProcedure
    .input(
      z.object({
        sessionId: z.string()
      })
    )
    .query(async ({ input }) => {
      const session = await stripe.checkout.sessions.retrieve(input.sessionId);
      return {
        email: session.customer_details?.email
      };
    }),

  // Handle subscription upgrade
  upgradeSubscription: protectedProcedure
    .input(
      z.object({
        newPlan: z.enum(["pro", "max"]),
        newPeriod: z.enum(["monthly", "yearly"])
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Ensure user is logged in
      if (!ctx.session?.user?.id) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to upgrade subscription"
        });
      }

      // Import subscription module
      const { upgradeSubscription } = await import("./stripeSubscription");

      // Ensure userId exists and is a string
      const userId = ctx.session.user.id;
      if (!userId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Invalid user ID"
        });
      }

      // Call the extracted function
      return await upgradeSubscription({
        userId,
        newPlan: input.newPlan,
        newPeriod: input.newPeriod,
        db: ctx.db
      });
    }),

  // Handle user plan update from Stripe webhook events
  updateUserPlanFromWebhook: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        plan: z.string(),
        period: z.string(),
        planStartDate: z.number(),
        planEndDate: z.number(),
        shouldResetCredits: z.string().optional(), // Changed to accept optional string
        stripeCustomerId: z.string().optional(),
        stripeSubscriptionId: z.string().optional()
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Import subscription module
      const { updateUserPlanFromWebhook } =
        await import("./stripeSubscription");

      // Call the extracted function
      return await updateUserPlanFromWebhook({
        userId: input.userId,
        plan: input.plan,
        period: input.period,
        planStartDate: input.planStartDate,
        planEndDate: input.planEndDate,
        shouldResetCredits: input.shouldResetCredits,
        stripeCustomerId: input.stripeCustomerId,
        stripeSubscriptionId: input.stripeSubscriptionId,
        db: ctx.db
      });
    }),

  // Save invoice record
  saveInvoice: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        stripeInvoiceId: z.string(),
        stripeSubscriptionId: z.string().optional(),
        amount: z.number(),
        currency: z.string().default("usd"),
        status: z.string(),
        billingReason: z.string().optional(),
        periodStart: z.number().optional(),
        periodEnd: z.number().optional(),
        paymentMethod: z.string().optional(),
        invoiceUrl: z.string().optional(),
        invoicePdf: z.string().optional(),
        metadata: z.string().optional()
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        // Import invoice module
        const { saveInvoice } = await import("./stripeInvoice");

        // Call the extracted function
        return await saveInvoice({
          userId: input.userId,
          stripeInvoiceId: input.stripeInvoiceId,
          stripeSubscriptionId: input.stripeSubscriptionId,
          amount: input.amount,
          currency: input.currency,
          status: input.status,
          billingReason: input.billingReason,
          periodStart: input.periodStart,
          periodEnd: input.periodEnd,
          paymentMethod: input.paymentMethod,
          invoiceUrl: input.invoiceUrl,
          invoicePdf: input.invoicePdf,
          metadata: input.metadata,
          db: ctx.db
        });
      } catch (error) {
        console.error("Error saving invoice:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Error saving invoice: ${error instanceof Error ? error.message : String(error)}`
        });
      }
    }),

  // Get user invoice records
  getUserInvoices: protectedProcedure.query(async ({ ctx }) => {
    try {
      // Ensure user is logged in
      if (!ctx.session?.user?.id) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "You must be logged in to view invoices"
        });
      }

      // Import invoice module
      const { getUserInvoices } = await import("./stripeInvoice");

      // Call the extracted function
      return await getUserInvoices({
        userId: ctx.session.user.id,
        db: ctx.db
      });
    } catch (error) {
      console.error("Error fetching user invoices:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Error fetching invoices: ${error instanceof Error ? error.message : String(error)}`
      });
    }
  }),

  // Create Stripe checkout session for flexible credits purchase
  createFlexibleCreditsCheckout: protectedProcedure
    .input(
      z.object({
        creditsAmount: z.number().int().positive()
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        // Ensure user is logged in
        if (!ctx.session?.user?.id) {
          throw new TRPCError({
            code: "UNAUTHORIZED",
            message: "You must be logged in to purchase credits"
          });
        }

        // Import flexible credits module
        const { createFlexibleCreditsCheckout } =
          await import("./stripeFlexCredits");

        // Call the extracted function
        return await createFlexibleCreditsCheckout({
          userId: ctx.session.user.id,
          creditsAmount: input.creditsAmount,
          db: ctx.db
        });
      } catch (error) {
        console.error("Error creating flexible credits checkout:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Error creating checkout session: ${(error as Error).message}`
        });
      }
    }),

  // Add flexible credits
  addFlexibleCredits: publicProcedure
    .input(
      z.object({
        userId: z.string(),
        creditsAmount: z.number().int().positive(),
        description: z.string().optional()
      })
    )
    .mutation(async ({ ctx, input }) => {
      try {
        // Import flexible credits module
        const { addFlexibleCredits } = await import("./stripeFlexCredits");

        // Call the extracted function
        return await addFlexibleCredits({
          userId: input.userId,
          creditsAmount: input.creditsAmount,
          description: input.description,
          db: ctx.db
        });
      } catch (error) {
        console.error("Error adding flexible credits:", error);
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Error adding flexible credits: ${(error as Error).message}`
        });
      }
    })
});
