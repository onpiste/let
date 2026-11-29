import { env } from "@/env.mjs";
import { TRPCError } from "@trpc/server";
import { and, eq, gte, sql, sum } from "drizzle-orm";
import Stripe from "stripe";

import { createLogger } from "@cot/extension-logger";
import { PLAN_TYPES } from "@cot/extension-shared/lib/utils/planConfig";

import { libraryImages, taskExecutions, users } from "../../db/schema";
import {
  createTRPCRouter,
  extensionProcedure,
  protectedProcedure
} from "../trpc";

const logger = createLogger("user:router:trpc");
// Initialize Stripe client
const stripe = new Stripe(env.STRIPE_SECRET_KEY, {
  apiVersion: "2025-02-24.acacia"
});

export const userRouter = createTRPCRouter({
  getUser: protectedProcedure.query(async ({ ctx }) => {
    const result = await ctx.db
      .select()
      .from(users)
      .where(eq(users.id, ctx.session.user?.id ?? ""))
      .limit(1);

    return result[0] || null;
  }),

  // Get user's flexible credits information
  getFlexibleCredits: protectedProcedure.query(async ({ ctx }) => {
    try {
      const userId = ctx.session.user?.id ?? "";

      // Import flexible credits table
      const { flexibleCredits } = await import("@/server/db/schema/premium");

      // Query user's flexible credit records
      const result = await ctx.db
        .select()
        .from(flexibleCredits)
        .where(eq(flexibleCredits.userId, userId))
        .limit(1);

      return (
        result[0] || { userId, amount: 0, totalPurchased: 0, totalUsed: 0 }
      );
    } catch (error) {
      console.error("Error fetching flexible credits:", error);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Error fetching flexible credits: ${error instanceof Error ? error.message : String(error)}`
      });
    }
  }),
  getUserInfo: protectedProcedure.query(async ({ ctx }) => {
    const result = await ctx.db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        usedCredits: users.usedCredits,
        planType: users.planType,
        storageUsed: users.storageUsed,
        monthlyCredits: users.monthlyCredits,
        lastCreditReset: users.lastCreditReset,
        planStartDate: users.planStartDate,
        planEndDate: users.planEndDate,
        subscriptionStatus: users.subscriptionStatus
      })
      .from(users)
      .where(eq(users.id, ctx.session.user?.id ?? ""))
      .limit(1);

    return (
      result[0] || {
        id: ctx.session.user?.id,
        name: ctx.session.user?.name,
        email: ctx.session.user?.email,
        usedCredits: 0,
        planType: PLAN_TYPES.FREE,
        storageUsed: 0,
        monthlyCredits: 20,
        lastCreditReset: null,
        planStartDate: null,
        planEndDate: null,
        subscriptionStatus: "active" // Default to active status
      }
    );
  }),
  calculateStorageUsed: protectedProcedure.mutation(async ({ ctx }) => {
    const userId = ctx.session.user?.id ?? "";

    // Query total size of all user's images
    const storageResult = await ctx.db
      .select({
        totalSize: sum(libraryImages.size)
      })
      .from(libraryImages)
      .where(eq(libraryImages.userId, userId));

    const totalSize = Number(storageResult[0]?.totalSize || 0);

    // Update storageUsed field in user table
    await ctx.db
      .update(users)
      .set({ storageUsed: totalSize })
      .where(eq(users.id, userId));

    logger.info(`Updated storage used for user ${userId}: ${totalSize} bytes`);

    return { storageUsed: totalSize };
  }),
  deleteAccount: protectedProcedure.mutation(async ({ ctx }) => {
    try {
      const userId = ctx.session.user?.id;
      if (!userId) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "User ID not found in session"
        });
      }

      // Get user information, including Stripe customer ID and subscription ID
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

      // Handle Stripe-related cleanup work
      if (user.stripeCustomerId) {
        // 1. If user has active subscription, cancel it
        if (user.stripeSubscriptionId) {
          try {
            // Cancel subscription immediately
            await stripe.subscriptions.cancel(user.stripeSubscriptionId);
            logger.info(
              `Canceled subscription ${user.stripeSubscriptionId} for user ${userId}`
            );
          } catch (error) {
            // Log error but continue processing
            logger.error(
              `Error canceling subscription: ${(error as Error).message}`
            );
          }
        }

        // 2. Update Stripe customer metadata, mark account as deleted
        try {
          await stripe.customers.update(user.stripeCustomerId, {
            metadata: {
              account_deleted: "true",
              deleted_at: new Date().toISOString()
            }
          });
          logger.info(
            `Updated Stripe customer metadata for ${user.stripeCustomerId}`
          );
        } catch (error) {
          // Log error but continue processing
          logger.error(
            `Error updating Stripe customer metadata: ${(error as Error).message}`
          );
        }
      }

      // Delete all user's images
      try {
        logger.info(`Deleting all images for user ${userId} from R2 storage`);

        // 1. Query all user's images
        const userImages = await ctx.db
          .select()
          .from(libraryImages)
          .where(eq(libraryImages.userId, userId));

        logger.info(
          `Found ${userImages.length} images to delete for user ${userId}`
        );

        // // 2. Delete each image from R2 storage
        // for (const image of userImages) {
        //   try {
        //     // Extract R2 key from URL
        //     const key = extractKeyFromUrl(image.url);
        //     await deleteFromR2(key, "[DELETE_ACCOUNT]");
        //     logger.info(`Deleted image ${image.id} with key ${key} from R2 storage`);
        //   } catch (imgError) {
        //     // Log error but continue processing other images
        //     logger.error(
        //       `Error deleting image ${image.id} from R2: ${(imgError as Error).message}`,
        //     );
        //   }
        // }

        // 3. Delete all image records from database
        if (userImages.length > 0) {
          await ctx.db
            .delete(libraryImages)
            .where(eq(libraryImages.userId, userId));
          logger.info(
            `Deleted all image records for user ${userId} from database`
          );
        }
      } catch (imagesError) {
        // Log error but continue deleting user account
        logger.error(
          `Error processing user images: ${(imagesError as Error).message}`
        );
      }

      // Finally delete user record
      await ctx.db.delete(users).where(eq(users.id, userId));

      logger.info(`User ${userId} deleted their account`);
    } catch (error) {
      logger.error(`Error deleting account: ${(error as Error).message}`);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Error deleting account: ${(error as Error).message}`
      });
    }
  }),

  // Extension-specific endpoints
  getExtensionUserInfo: extensionProcedure.query(async ({ ctx }) => {
    const userId = ctx.extensionUser.userId;

    const result = await ctx.db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        image: users.image,
        usedCredits: users.usedCredits,
        planType: users.planType,
        storageUsed: users.storageUsed,
        monthlyCredits: users.monthlyCredits,
        lastCreditReset: users.lastCreditReset,
        planStartDate: users.planStartDate,
        planEndDate: users.planEndDate,
        subscriptionStatus: users.subscriptionStatus
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return (
      result[0] || {
        id: userId,
        name: ctx.extensionUser.email.split("@")[0], // Use email prefix as fallback name
        email: ctx.extensionUser.email,
        image: null, // No image for fallback user
        usedCredits: 0,
        planType: PLAN_TYPES.FREE,
        storageUsed: 0,
        monthlyCredits: 20,
        lastCreditReset: null,
        planStartDate: null,
        planEndDate: null,
        subscriptionStatus: "active"
      }
    );
  }),

  // Get usage activity for heatmap visualization
  getUsageActivity: protectedProcedure.query(async ({ ctx }) => {
    try {
      const userId = ctx.session.user?.id ?? "";

      // Calculate date one year ago
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
      const oneYearAgoTimestamp = oneYearAgo.getTime();

      // Query task executions for the last year
      const executions = await ctx.db
        .select({
          timestamp: taskExecutions.timestamp,
          totalTokens: taskExecutions.totalTokens
        })
        .from(taskExecutions)
        .where(
          and(
            eq(taskExecutions.userId, userId),
            gte(taskExecutions.timestamp, new Date(oneYearAgoTimestamp))
          )
        );

      // Group by date and count
      const activityMap = new Map<string, number>();

      for (const execution of executions) {
        if (execution.timestamp) {
          const date = new Date(execution.timestamp);
          const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; // YYYY-MM-DD format

          activityMap.set(dateStr, (activityMap.get(dateStr) || 0) + 1);
        }
      }

      // Convert map to array format required by ActivityHeatmap
      const activityData = Array.from(activityMap.entries()).map(
        ([date, count]) => ({
          date,
          count
        })
      );

      return activityData;
    } catch (error) {
      logger.error(
        `Error fetching usage activity: ${(error as Error).message}`
      );
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Error fetching usage activity: ${(error as Error).message}`
      });
    }
  }),

  // Get usage statistics grouped by use case type
  getUsageByType: protectedProcedure.query(async ({ ctx }) => {
    try {
      const userId = ctx.session.user?.id ?? "";

      // Query task executions grouped by useCase
      const results = await ctx.db
        .select({
          useCase: taskExecutions.useCase,
          taskCount: sql<number>`count(*)`.as("taskCount"),
          totalTokens: sum(taskExecutions.totalTokens).as("totalTokens"),
          avgTokens: sql<number>`avg(${taskExecutions.totalTokens})`.as(
            "avgTokens"
          )
        })
        .from(taskExecutions)
        .where(eq(taskExecutions.userId, userId))
        .groupBy(taskExecutions.useCase);

      // Aggregate data: merge navigator + planner -> agent, scraper -> scrape
      const aggregated = new Map<
        "summary" | "ask" | "agent" | "scrape",
        {
          taskCount: number;
          totalTokens: number;
          avgTokens: number;
        }
      >();

      // Initialize all types with zero values
      aggregated.set("summary", { taskCount: 0, totalTokens: 0, avgTokens: 0 });
      aggregated.set("ask", { taskCount: 0, totalTokens: 0, avgTokens: 0 });
      aggregated.set("agent", { taskCount: 0, totalTokens: 0, avgTokens: 0 });
      aggregated.set("scrape", { taskCount: 0, totalTokens: 0, avgTokens: 0 });

      for (const result of results) {
        const useCase = result.useCase;
        const taskCount = Number(result.taskCount) || 0;
        const totalTokens = Number(result.totalTokens) || 0;
        const _avgTokens = Number(result.avgTokens) || 0;

        if (useCase === "summary") {
          const existing = aggregated.get("summary")!;
          aggregated.set("summary", {
            taskCount: existing.taskCount + taskCount,
            totalTokens: existing.totalTokens + totalTokens,
            avgTokens:
              existing.taskCount + taskCount > 0
                ? (existing.totalTokens + totalTokens) /
                  (existing.taskCount + taskCount)
                : 0
          });
        } else if (useCase === "ask") {
          const existing = aggregated.get("ask")!;
          aggregated.set("ask", {
            taskCount: existing.taskCount + taskCount,
            totalTokens: existing.totalTokens + totalTokens,
            avgTokens:
              existing.taskCount + taskCount > 0
                ? (existing.totalTokens + totalTokens) /
                  (existing.taskCount + taskCount)
                : 0
          });
        } else if (useCase === "navigator" || useCase === "planner") {
          const existing = aggregated.get("agent")!;
          aggregated.set("agent", {
            taskCount: existing.taskCount + taskCount,
            totalTokens: existing.totalTokens + totalTokens,
            avgTokens:
              existing.taskCount + taskCount > 0
                ? (existing.totalTokens + totalTokens) /
                  (existing.taskCount + taskCount)
                : 0
          });
        } else if (useCase === "scraper") {
          const existing = aggregated.get("scrape")!;
          aggregated.set("scrape", {
            taskCount: existing.taskCount + taskCount,
            totalTokens: existing.totalTokens + totalTokens,
            avgTokens:
              existing.taskCount + taskCount > 0
                ? (existing.totalTokens + totalTokens) /
                  (existing.taskCount + taskCount)
                : 0
          });
        }
      }

      // Convert to array format
      return Array.from(aggregated.entries()).map(([type, stats]) => ({
        type,
        taskCount: stats.taskCount,
        totalTokens: Math.round(stats.totalTokens),
        avgTokens: Math.round(stats.avgTokens)
      }));
    } catch (error) {
      logger.error(`Error fetching usage by type: ${(error as Error).message}`);
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Error fetching usage by type: ${(error as Error).message}`
      });
    }
  })
});
