import { describe, expect, it } from "vitest";

import { mcpCallReadOnly, readOnlyByName } from "./mcp-policy";

const NO_HINTS = { readOnly: null, destructive: null };

describe("readOnlyByName", () => {
  it("lets reads through", () => {
    for (const name of [
      "GMAIL_FETCH_EMAILS",
      "notion-search",
      "listIssues",
      "get_page",
      "COMPOSIO_SEARCH_TOOLS"
    ]) {
      expect(readOnlyByName(name), name).toBe(true);
    }
  });

  it("treats writes and unclear names as writes", () => {
    for (const name of [
      "GMAIL_SEND_EMAIL",
      "notion-create-pages",
      "deleteIssue",
      "find_and_update",
      "COMPOSIO_MULTI_EXECUTE_TOOL",
      "COMPOSIO_REMOTE_BASH_TOOL",
      "do_something"
    ]) {
      expect(readOnlyByName(name), name).toBe(false);
    }
  });
});

describe("mcpCallReadOnly", () => {
  it("follows the server's annotations over the name", () => {
    expect(
      mcpCallReadOnly("sync", { readOnly: true, destructive: null }, {})
    ).toBe(true);
    expect(
      mcpCallReadOnly("get_page", { readOnly: false, destructive: null }, {})
    ).toBe(false);
    expect(
      mcpCallReadOnly("get_page", { readOnly: true, destructive: true }, {})
    ).toBe(false);
  });

  it("falls back to the name without annotations", () => {
    expect(mcpCallReadOnly("list_files", NO_HINTS, {})).toBe(true);
    expect(mcpCallReadOnly("send_message", NO_HINTS, {})).toBe(false);
  });

  it("judges a batch by the tools it runs", () => {
    const batch = (...slugs: string[]) => ({
      tools: slugs.map((tool_slug) => ({ tool_slug, arguments: {} }))
    });
    const executor = "COMPOSIO_MULTI_EXECUTE_TOOL";
    expect(
      mcpCallReadOnly(executor, NO_HINTS, batch("GMAIL_FETCH_EMAILS"))
    ).toBe(true);
    expect(
      mcpCallReadOnly(
        executor,
        { readOnly: false, destructive: true },
        batch("GMAIL_FETCH_EMAILS", "GMAIL_SEND_EMAIL")
      )
    ).toBe(false);
    expect(mcpCallReadOnly(executor, NO_HINTS, { tools: [] })).toBe(false);
    expect(mcpCallReadOnly(executor, NO_HINTS, { tools: [{}] })).toBe(false);
  });
});
