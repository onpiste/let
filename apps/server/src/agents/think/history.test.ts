import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import type { UIMessage } from "ai";
import { describe, expect, it, vi } from "vitest";

import { ChatHistory } from "./history";

// Both reach `cloudflare:workers`, which only exists in workerd.
vi.mock("../../log/logger", () => ({ log: { warn: vi.fn() } }));
vi.mock("./title", () => ({ generateTitle: vi.fn() }));

/** The agent's `sql` tag, backed by an in-memory SQLite database. */
function history() {
  const db = new DatabaseSync(":memory:");
  const sql = <T>(strings: TemplateStringsArray, ...values: unknown[]) =>
    // Rows come back untyped; the caller names their shape, as in the SDK.
    db.prepare(strings.join("?")).all(...(values as SQLInputValue[])) as T[];
  return new ChatHistory({ sql });
}

const said = (text: string): UIMessage[] => [
  { id: text, role: "user", parts: [{ type: "text", text }] }
];

describe("archiving chats", () => {
  it("moves a chat between the history list and the archive", () => {
    const chats = history();
    chats.record("a", said("first"), false);
    chats.record("b", said("second"), false);

    chats.archive("a", true);
    expect(chats.page(null, false).chats.map((c) => c.id)).toEqual(["b"]);
    expect(chats.page(null, true).chats).toMatchObject([
      { id: "a", archived: true }
    ]);
    expect(chats.list().map((c) => c.id)).toEqual(["b"]);

    chats.archive("a", false);
    expect(chats.page(null, true).chats).toEqual([]);
    // Newest first; b was written last (or ties and wins on id).
    expect(chats.page(null, false).chats.map((c) => c.id)).toEqual(["b", "a"]);
  });

  it("leaves archived chats out of search", () => {
    const chats = history();
    chats.record("a", said("tomato soup"), false);
    chats.record("b", said("tomato salad"), false);
    chats.archive("a", true);
    expect(chats.find("tomato").map((c) => c.id)).toEqual(["b"]);
    expect(chats.isArchived("a")).toBe(true);
    expect(chats.isArchived("b")).toBe(false);
  });

  it("brings a chat back when a turn starts in it", () => {
    const chats = history();
    chats.record("a", said("hello"), false);
    chats.archive("a", true);
    chats.setRunning("a", true);
    expect(chats.page(null, false).chats).toMatchObject([
      { id: "a", archived: false }
    ]);
  });

  it("stops using the chat it archives", () => {
    const chats = history();
    chats.record("a", said("hello"), false);
    chats.setActive("a");
    chats.archive("a", true);
    expect(chats.activeId()).not.toBe("a");
  });

  it("refuses a chat that does not exist", () => {
    expect(() => history().archive("gone", true)).toThrow(/no longer exists/);
  });
});
