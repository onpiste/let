/**
 * Which MCP tool calls may run without the user's approval (issue #16). An
 * MCP server can send mail, delete pages or move money on one model
 * decision, so only calls that clearly just read run on their own; unsure
 * counts as a write.
 */

/** The MCP tool annotations the policy reads; null when the server left one out. */
export type McpToolHints = {
  readOnly: boolean | null;
  destructive: boolean | null;
};

const READ_WORDS = new Set([
  "browse",
  "check",
  "count",
  "describe",
  "fetch",
  "find",
  "get",
  "list",
  "lookup",
  "query",
  "read",
  "retrieve",
  "search",
  "show",
  "view"
]);

// A name with any of these is a write even if it also reads ("find and
// delete"). Deliberately broad: a false positive costs one click.
const WRITE_WORDS = new Set([
  "add",
  "apply",
  "approve",
  "archive",
  "assign",
  "book",
  "cancel",
  "charge",
  "clear",
  "close",
  "comment",
  "create",
  "delete",
  "deploy",
  "edit",
  "execute",
  "forward",
  "grant",
  "insert",
  "invite",
  "label",
  "manage",
  "mark",
  "merge",
  "modify",
  "move",
  "patch",
  "pay",
  "post",
  "publish",
  "put",
  "refund",
  "reject",
  "remove",
  "rename",
  "replace",
  "reply",
  "reset",
  "revoke",
  "run",
  "schedule",
  "send",
  "set",
  "share",
  "star",
  "submit",
  "transfer",
  "trash",
  "update",
  "upload",
  "write"
]);

/** `GMAIL_FETCH_EMAILS`, `notion-search`, `listIssues` → their words. */
function words(name: string) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** A tool reads only when its name says so and says nothing of writing. */
export function readOnlyByName(name: string) {
  const parts = words(name);
  return (
    parts.some((word) => READ_WORDS.has(word)) &&
    !parts.some((word) => WRITE_WORDS.has(word))
  );
}

/**
 * The tool slugs a batching tool runs, such as Composio's
 * `COMPOSIO_MULTI_EXECUTE_TOOL` (`{ tools: [{ tool_slug, arguments }] }`),
 * or null when the call isn't one.
 */
function batchedSlugs(input: unknown) {
  if (typeof input !== "object" || input === null || !("tools" in input)) {
    return null;
  }
  const { tools } = input;
  if (!Array.isArray(tools) || tools.length === 0) return null;
  const slugs: string[] = [];
  for (const entry of tools) {
    if (
      typeof entry !== "object" ||
      entry === null ||
      !("tool_slug" in entry) ||
      typeof entry.tool_slug !== "string"
    ) {
      return null;
    }
    slugs.push(entry.tool_slug);
  }
  return slugs;
}

/**
 * Whether this call only reads. A batch is judged by the tools it runs, so
 * reading mail through Composio doesn't ask while sending it does. Then the
 * server's own annotations decide, then the tool's name.
 */
export function mcpCallReadOnly(
  name: string,
  hints: McpToolHints,
  input: unknown
) {
  const slugs = batchedSlugs(input);
  if (slugs) return slugs.every(readOnlyByName);
  if (hints.destructive === true) return false;
  if (hints.readOnly !== null) return hints.readOnly;
  return readOnlyByName(name);
}
