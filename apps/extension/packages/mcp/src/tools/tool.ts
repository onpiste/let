import type { Context } from "@/context";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import type { JsonSchema7Type } from "zod-to-json-schema";

type ToolSchema = {
  name: string;
  description: string;
  inputSchema: JsonSchema7Type;
};

export type Tool = {
  schema: ToolSchema;
  handle: (
    context: Context,
    params?: Record<string, any>
  ) => Promise<CallToolResult>;
};

export type ToolFactory = (snapshot: boolean) => Tool;
