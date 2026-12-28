import { jsonSchema, tool, type JSONSchema7, type ToolSet } from "ai";

import type { ApprovalMode } from "@runlet/shared";

import { mcpCallReadOnly, type McpToolHints } from "./mcp-policy";

/** JSON, which is what MCP schemas and results are and what RPC carries. */
export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json };

/** One tool of a connected MCP server, as the assistant lists it. */
export type McpToolInfo = {
  serverId: string;
  name: string;
  description: string | null;
  inputSchema: Json;
  hints: McpToolHints;
};

export type McpCaller = {
  callMcp(
    serverId: string,
    name: string,
    args: Record<string, Json>
  ): Promise<Json>;
};

/** What a turn with nobody to approve gets instead of a write. */
const UNATTENDED_WRITE =
  "This action changes data, which needs the user's approval in the app; it can't run here. Tell the user to ask for it in the Runlet app.";

/**
 * The user's MCP tools for a chat. The connections and OAuth tokens stay in
 * the assistant, which every chat shares; a call goes back to it over RPC.
 * Keys match the SDK's own (`tool_<serverId>_<name>`), which the clients'
 * tool chips label from the MCP state.
 *
 * Calls that may write wait for approval unless the user chose "Never ask";
 * in a Telegram or scheduled turn, where nobody can approve, they are
 * refused. Reads always run (mcp-policy.ts).
 */
export function mcpTools(
  caller: McpCaller,
  tools: McpToolInfo[],
  {
    approvalMode,
    unattended
  }: {
    approvalMode: () => ApprovalMode;
    unattended: boolean;
  }
): ToolSet {
  return Object.fromEntries(
    tools.map((info) => {
      const readOnly = (input: unknown) =>
        mcpCallReadOnly(info.name, info.hints, input);
      return [
        `tool_${info.serverId.replace(/-/g, "")}_${info.name}`,
        tool({
          description: info.description ?? undefined,
          // Trust boundary: the schema the MCP server published.
          inputSchema: jsonSchema<Record<string, Json>>(
            info.inputSchema as JSONSchema7
          ),
          needsApproval: (input) =>
            !unattended && approvalMode() !== "yolo" && !readOnly(input),
          execute: async (args) =>
            unattended && !readOnly(args)
              ? UNATTENDED_WRITE
              : caller.callMcp(info.serverId, info.name, args)
        })
      ];
    })
  );
}
