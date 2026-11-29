import { BROWSER_OPERATIONS } from "@/constants/browser-operations";
import type { Context } from "@/context";
import {
  ClickToolSchema,
  SelectOptionToolSchema,
  SnapshotToolSchema,
  TypeToolSchema
} from "@/types/tools";
import { captureAriaSnapshot } from "@/utils/aria-snapshot";
import { zodToJsonSchema } from "zod-to-json-schema";

import type { Tool } from "./tool";

export const snapshot: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.SNAPSHOT,
    description: "Capture accessibility snapshot of the current page",
    inputSchema: zodToJsonSchema(SnapshotToolSchema.shape.arguments)
  },
  handle: async (context: Context) => {
    return await captureAriaSnapshot(context);
  }
};

export const click: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.CLICK,
    description: "Perform click on a web page",
    inputSchema: zodToJsonSchema(ClickToolSchema.shape.arguments)
  },
  handle: async (context: Context, params) => {
    const validatedParams = ClickToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.CLICK, validatedParams);
    const snapshot = await captureAriaSnapshot(context);
    return {
      content: [
        {
          type: "text",
          text: `Clicked "${validatedParams.element}"`
        },
        ...snapshot.content
      ]
    };
  }
};

export const type: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.TYPE,
    description: "Type text into editable element",
    inputSchema: zodToJsonSchema(TypeToolSchema.shape.arguments)
  },
  handle: async (context: Context, params) => {
    const validatedParams = TypeToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.TYPE, validatedParams);
    const snapshot = await captureAriaSnapshot(context);
    return {
      content: [
        {
          type: "text",
          text: `Typed "${validatedParams.text}" into "${validatedParams.element}"${validatedParams.submit ? " and submitted" : ""}`
        },
        ...snapshot.content
      ]
    };
  }
};

export const selectOption: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.SELECT_OPTION,
    description: "Select an option in a dropdown",
    inputSchema: zodToJsonSchema(SelectOptionToolSchema.shape.arguments)
  },
  handle: async (context: Context, params) => {
    const validatedParams =
      SelectOptionToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(
      BROWSER_OPERATIONS.SELECT_OPTION,
      validatedParams
    );
    const snapshot = await captureAriaSnapshot(context);
    return {
      content: [
        {
          type: "text",
          text: `Selected options [${validatedParams.values.join(", ")}] in "${validatedParams.element}"`
        },
        ...snapshot.content
      ]
    };
  }
};
