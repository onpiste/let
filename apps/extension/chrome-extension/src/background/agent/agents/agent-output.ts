import type { ToolCall } from "../llm/types";

/**
 * The message history shows earlier steps as calls to a pseudo-tool named
 * `AgentOutput` (messages/service.ts), so models sometimes answer with one:
 * `{"current_state": …, "action": [{"click_element": {"index": 3}}]}`.
 * That tool doesn't exist; turn it into the real calls it names.
 */
export function expandAgentOutputCalls(toolCalls: ToolCall[]): ToolCall[] {
  return toolCalls.flatMap((call) => {
    if (call.function.name !== "AgentOutput") return [call];
    let actions: unknown;
    try {
      // Trust boundary: model output.
      actions = (JSON.parse(call.function.arguments) as { action?: unknown })
        .action;
    } catch {
      return [call];
    }
    if (!Array.isArray(actions)) return [call];
    const expanded = actions.flatMap((action, i): ToolCall[] => {
      if (!action || typeof action !== "object") return [];
      return Object.entries(action as Record<string, unknown>).map(
        ([name, args]) => ({
          id: `${call.id}-${i}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args ?? {}) }
        })
      );
    });
    return expanded.length > 0 ? expanded : [call];
  });
}
