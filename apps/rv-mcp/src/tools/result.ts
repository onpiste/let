import type { CallToolResult } from "@modelcontextprotocol/server";

/** JSON for the model, plus the same object for UI widgets (Apps SDK). */
export function json(value: Record<string, unknown>): CallToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value
  };
}

/** Failures go back as text so the model can explain or retry. */
export function failure(error: unknown): CallToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return { isError: true, content: [{ type: "text", text: message }] };
}
