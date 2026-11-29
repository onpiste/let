import { BROWSER_OPERATIONS } from "@/constants/browser-operations";
import { GetConsoleLogsToolSchema, ScreenshotToolSchema } from "@/types/tools";
import { zodToJsonSchema } from "zod-to-json-schema";

import { createLogger } from "@cot/extension-logger";

import type { Tool } from "./tool";

const logger = createLogger("mcp:tools:custom");
export const getConsoleLogs: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.GET_CONSOLE_LOGS,
    description: "Get the console logs from the browser",
    inputSchema: zodToJsonSchema(GetConsoleLogsToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { msgType } = GetConsoleLogsToolSchema.shape.arguments.parse(params);
    const consoleLogs = await context.sendSocketMessage(
      BROWSER_OPERATIONS.GET_CONSOLE_LOGS,
      {
        msgType
      }
    );
    logger.info("consoleLogs", consoleLogs);
    const text: string = consoleLogs
      .map((log: any) => JSON.stringify(log))
      .join("\n");
    return {
      content: [{ type: "text", text }]
    };
  }
};

export const screenshot: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.SCREENSHOT,
    description: "Take a screenshot of the current page",
    inputSchema: zodToJsonSchema(ScreenshotToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { fullPage } = ScreenshotToolSchema.shape.arguments.parse(params);
    const screenshot = await context.sendSocketMessage(
      BROWSER_OPERATIONS.SCREENSHOT,
      { fullPage }
    );
    return {
      content: [
        {
          type: "image",
          data: screenshot,
          mimeType: "image/jpeg"
        }
      ]
    };
  }
};
