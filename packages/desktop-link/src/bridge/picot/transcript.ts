/**
 * Turns pi `AgentMessage`s (see Picot's embedded pi docs, rpc.md "Message
 * Types") into short text a chat model can read: what was asked, what the
 * agent said, and which tools it ran. Thinking and tool output are left out;
 * they are long and the session in Picot has them in full.
 */

const TEXT_MAX = 2000;
const TOOL_ARGS_MAX = 120;

type Block = {
  type?: unknown;
  text?: unknown;
  name?: unknown;
  arguments?: unknown;
};

const clip = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max)}…` : value;

function blocks(content: unknown): Block[] {
  if (typeof content === "string") return [{ type: "text", text: content }];
  return Array.isArray(content)
    ? content.filter((b): b is Block => typeof b === "object" && b !== null)
    : [];
}

function textOf(content: unknown): string {
  return blocks(content)
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("\n")
    .trim();
}

function line(message: unknown): string | null {
  if (typeof message !== "object" || message === null) return null;
  const m = message as Record<string, unknown>;
  switch (m.role) {
    case "user": {
      const said = textOf(m.content);
      return said ? `User: ${clip(said, TEXT_MAX)}` : null;
    }
    case "assistant": {
      const parts: string[] = [];
      const said = textOf(m.content);
      if (said) parts.push(`Agent: ${clip(said, TEXT_MAX)}`);
      for (const b of blocks(m.content)) {
        if (b.type !== "toolCall" || typeof b.name !== "string") continue;
        parts.push(
          `  → ${b.name} ${clip(JSON.stringify(b.arguments ?? {}), TOOL_ARGS_MAX)}`
        );
      }
      if (m.stopReason === "error" || m.stopReason === "aborted") {
        const reason =
          typeof m.errorMessage === "string" ? `: ${m.errorMessage}` : "";
        parts.push(`  (${m.stopReason}${reason})`);
      }
      return parts.length ? parts.join("\n") : null;
    }
    case "toolResult":
      return m.isError === true && typeof m.toolName === "string"
        ? `  ✗ ${m.toolName} failed`
        : null;
    default:
      return null;
  }
}

export function formatTranscript(messages: unknown[]): string {
  return messages
    .map(line)
    .filter((l): l is string => l !== null)
    .join("\n");
}

/** The agent's last words: its most recent text reply, if any. */
export function lastReply(messages: unknown[]): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i] as Record<string, unknown> | null;
    if (m?.role !== "assistant") continue;
    const said = textOf(m.content);
    if (said) return said;
  }
  return null;
}
