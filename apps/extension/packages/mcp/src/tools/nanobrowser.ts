/**
 * Onpiste-specific tools that leverage the browser extension's capabilities
 */

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { createLogger } from "@onpiste/logger";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { BROWSER_OPERATIONS } from "@/constants/browser-operations";
import type { Context } from "@/context";
import { RunTaskToolSchema } from "@/types/tools";
import type { Tool } from "./tool";

const logger = createLogger("mcp:tools:nanobrowser");
// Simple schema for navigation
const NavigateToolSchema = z.object({
  url: z.string().describe("The URL to navigate to"),
});

/**
 * Run task tool - the primary onpiste capability
 * Allows AI to request the browser extension to perform complex tasks
 */
export const runTask: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.RUN_TASK,
    description: "Request the agent to complete a task within the browser environment",
    inputSchema: zodToJsonSchema(RunTaskToolSchema.shape.arguments),
  },
  handle: async (context: Context, params): Promise<CallToolResult> => {
    const startTime = Date.now();
    const validatedParams = RunTaskToolSchema.shape.arguments.parse(params);

    await logger.info("Starting task execution", {
      task: validatedParams.task,
      context: validatedParams.context || "",
      toolName: BROWSER_OPERATIONS.RUN_TASK,
    });

    if (!validatedParams.task) {
      await logger.warn("Task execution failed: no task provided");
      return {
        content: [
          {
            type: "text",
            text: "Error: Task description is required",
          },
        ],
        isError: true,
      };
    }

    try {
      const result = await context.sendSocketMessage(
        BROWSER_OPERATIONS.RUN_TASK,
        {
          task: validatedParams.task,
          context: validatedParams.context || "",
        },
        {
          timeoutMs: 300000,
        },
      );

      const executionTime = Date.now() - startTime;

      await logger.info("Task execution completed successfully", {
        task: validatedParams.task,
        executionTime,
        resultType: typeof result,
        hasResult: !!result,
      });

      return {
        content: [
          {
            type: "text",
            text: formatSuccessResult(validatedParams.task, result),
          },
        ],
      };
    } catch (error) {
      const executionTime = Date.now() - startTime;

      await logger.error("Task execution failed", error as Error, {
        task: validatedParams.task,
        context: validatedParams.context || "",
        executionTime,
        errorType: error instanceof Error ? error.constructor.name : typeof error,
      });

      await logger.debug("Error details", {
        error: error instanceof Error ? error.message : String(error),
      });

      const errorMessage = formatErrorResult(validatedParams.task, error);

      return {
        content: [
          {
            type: "text",
            text: errorMessage,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * Enhanced navigate tool with onpiste-specific optimizations
 */
export const navigateToUrl: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.NAVIGATE_TO,
    description: "Navigate to a specified URL with onpiste optimizations",
    inputSchema: zodToJsonSchema(NavigateToolSchema),
  },
  handle: async (context: Context, params): Promise<CallToolResult> => {
    const validatedParams = NavigateToolSchema.parse(params);

    await logger.info("Starting navigation", {
      url: validatedParams.url,
      toolName: BROWSER_OPERATIONS.NAVIGATE_TO,
    });

    if (!validatedParams.url) {
      await logger.warn("Navigation failed: no URL provided");
      return {
        content: [
          {
            type: "text",
            text: "Error: URL is required for navigation",
          },
        ],
        isError: true,
      };
    }

    try {
      await context.sendRpcRequest(BROWSER_OPERATIONS.NAVIGATE_TO, {
        url: validatedParams.url,
      });

      await logger.info("Navigation completed successfully", {
        url: validatedParams.url,
      });

      return {
        content: [
          {
            type: "text",
            text: `Navigated to ${validatedParams.url}`,
          },
        ],
      };
    } catch (error) {
      await logger.error("Navigation failed", error as Error, {
        url: validatedParams.url,
        errorType: error instanceof Error ? error.constructor.name : typeof error,
      });

      return {
        content: [
          {
            type: "text",
            text: `Failed to navigate to ${validatedParams.url}: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  },
};

/**
 * Format successful task execution result
 */
function formatSuccessResult(task: string, response: any): string {
  logger.debug("Formatting successful task execution result", {
    task,
    result: JSON.stringify(response),
  });
  return JSON.stringify(response);
}

/**
 * Format error result
 */
function formatErrorResult(task: string, error: any): string {
  if (error instanceof Error) {
    if (error.message.includes("timeout")) {
      return "Task execution timed out";
    } else if (error.message.includes("connection")) {
      return "Connection error: Unable to connect to browser extension";
    } else {
      return `Error: ${error.message}`;
    }
  } else if (typeof error === "object" && error !== null) {
    return `Error: ${JSON.stringify(error)}`;
  } else {
    return `Error: ${String(error)}`;
  }
}
