import type { CallToolResult } from "@modelcontextprotocol/server";

/** JSON for the model, plus the same object for UI widgets (Apps SDK). */
export function json(value: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value
  };
}

/**
 * Failures go back as text so the model can explain or retry. The HTTP
 * response is still a 200, so log them: otherwise Workers Logs can't tell a
 * failed tool call from a good one.
 */
export function failure(tool: string, error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  console.warn(JSON.stringify({ scope: "rv-mcp", tool, error: message }));
  return { isError: true, content: [{ type: "text", text: message }] };
}
