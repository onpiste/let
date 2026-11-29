import { verifyExtensionToken } from "@/lib/extensionAuth";
import { getRequestDB } from "@/server/db";
import { taskExecutions, users } from "@/server/db/schema";
import type { TaskUseCase, UsageSyncRequest } from "@/types/usage";
import { eq, sql } from "drizzle-orm";
import { type NextRequest, NextResponse } from "next/server";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("sync-usage:api");
/**
 * Infer use case from task title
 * Returns a valid useCase value for the task_executions table
 */
function inferUseCase(taskTitle: string): TaskUseCase {
  const titleLower = taskTitle.toLowerCase();

  if (titleLower.includes("summary") || titleLower.includes("summarize")) {
    return "summary";
  }
  if (
    titleLower.includes("scrape") ||
    titleLower.includes("extract") ||
    titleLower.includes("table")
  ) {
    return "scraper";
  }
  if (
    titleLower.includes("ask") ||
    titleLower.includes("question") ||
    titleLower.includes("?")
  ) {
    return "ask";
  }
  if (titleLower.includes("plan") || titleLower.includes("strategy")) {
    return "planner";
  }

  // Default to navigator for general tasks
  return "navigator";
}

export async function POST(req: NextRequest) {
  try {
    const db = await getRequestDB();
    const authHeader = req.headers.get("authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { error: "Missing or invalid authorization header" },
        { status: 401 }
      );
    }

    const token = authHeader.slice(7);

    // Verify extension token and get user info
    const extensionUser = await verifyExtensionToken(token);
    if (!extensionUser) {
      return NextResponse.json(
        { error: "Invalid or expired token" },
        { status: 401 }
      );
    }

    const { taskExecutions: taskExecutionsData } =
      (await req.json()) as UsageSyncRequest;

    if (!Array.isArray(taskExecutionsData) || taskExecutionsData.length === 0) {
      return NextResponse.json(
        { error: "No task executions provided" },
        { status: 400 }
      );
    }

    logger.info(
      `Syncing ${taskExecutionsData.length} task executions for user ${extensionUser.userId}`
    );

    let recordedCount = 0;
    let totalTokensSynced = 0;

    // Process each task execution with proper await
    for (const taskExecution of taskExecutionsData) {
      try {
        const useCase = inferUseCase(taskExecution.taskTitle);
        const timestamp = Date.now();

        // Insert task execution using Drizzle ORM - MUST await!
        await db.insert(taskExecutions).values({
          userId: extensionUser.userId,
          taskId: taskExecution.taskId || null,
          taskTitle: taskExecution.taskTitle,
          status: taskExecution.status,
          useCase,
          totalTokens: taskExecution.totalTokens,
          promptTokens: taskExecution.promptTokens,
          completionTokens: taskExecution.completionTokens,
          executionTimeMs: taskExecution.executionTimeMs || 0,
          url: taskExecution.url || null,
          timestamp: new Date(timestamp),
          createdAt: new Date(timestamp)
        });

        // Update user credits - also MUST await!
        await db
          .update(users)
          .set({
            usedCredits: sql`${users.usedCredits} + ${taskExecution.totalTokens}`,
            updatedAt: new Date(timestamp)
          })
          .where(eq(users.id, extensionUser.userId));

        recordedCount++;
        totalTokensSynced += taskExecution.totalTokens;

        logger.info(
          `Recorded task execution: ${taskExecution.totalTokens} tokens`
        );
      } catch (error) {
        // Log but continue processing other tasks
        logger.error(
          `Failed to record task execution ${taskExecution.taskId}: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }

    logger.info(
      `Successfully recorded ${recordedCount}/${taskExecutionsData.length} task executions for user ${extensionUser.userId}, total tokens: ${totalTokensSynced}`
    );

    return NextResponse.json({
      success: true,
      processedCount: recordedCount,
      totalTokensSynced,
      message: `Synchronized ${recordedCount} task executions`
    });
  } catch (error) {
    logger.error(
      `Error in usage sync API: ${error instanceof Error ? error.message : String(error)}`
    );
    return NextResponse.json(
      {
        error: "Internal server error",
        message: error instanceof Error ? error.message : String(error)
      },
      { status: 500 }
    );
  }
}
