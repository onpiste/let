import { DatabaseSync, type SQLInputValue } from "node:sqlite";

import type { UIMessage } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";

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

  it("keeps archived chats in search", () => {
    const chats = history();
    chats.record("a", said("tomato soup"), false);
    chats.archive("a", true);
    expect(chats.find("tomato")).toMatchObject([{ id: "a", archived: true }]);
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

describe("pinning chats", () => {
  it("lists pinned chats apart, with the first page only", () => {
    const chats = history();
    chats.record("a", said("first"), false);
    chats.record("b", said("second"), false);
    chats.pin("a", true);
    const page = chats.page(null, false);
    expect(page.chats.map((c) => c.id)).toEqual(["b"]);
    expect(page.pinned).toMatchObject([
      { main: true },
      { id: "a", pinned: true }
    ]);
    expect(chats.page(null, true).pinned).toBeUndefined();

    chats.pin("a", false);
    expect(chats.page(null, false).pinned).toMatchObject([{ main: true }]);
  });

  it("unpins a chat it archives", () => {
    const chats = history();
    chats.record("a", said("hello"), false);
    chats.pin("a", true);
    chats.archive("a", true);
    chats.archive("a", false);
    expect(chats.page(null, false).pinned).toMatchObject([{ main: true }]);
    expect(chats.list()[0]?.pinned).toBeUndefined();
  });
});

describe("unread chats", () => {
  it("marks a chat unread until it is seen", () => {
    const chats = history();
    chats.record("a", said("hello"), false);
    expect(chats.list()[0]?.unread).toBeUndefined();

    chats.setUnread("a", true);
    expect(chats.list()).toMatchObject([{ id: "a", unread: true }]);
    expect(chats.page(null, false).chats).toMatchObject([{ unread: true }]);

    chats.setUnread("a", false);
    expect(chats.list()[0]?.unread).toBeUndefined();
  });
});

describe("the main chat", () => {
  afterEach(() => void vi.useRealTimers());

  it("leads the list, once, before and after its first message", () => {
    const chats = history();
    const main = chats.mainId();
    expect(chats.page(null, false).pinned).toMatchObject([
      { id: main, title: "Main chat", main: true }
    ]);

    chats.record(main, said("hello"), false);
    chats.setUnread(main, true);
    const page = chats.page(null, false);
    expect(page.chats).toEqual([]);
    expect(page.pinned).toMatchObject([
      { id: main, title: "Main chat", main: true, unread: true }
    ]);
  });

  it("opens on start unless another chat was just in use", () => {
    vi.useFakeTimers();
    const chats = history();
    expect(chats.startId()).toBe(chats.mainId());

    chats.setActive("a");
    expect(chats.startId()).toBe("a");
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(chats.startId()).toBe(chats.mainId());
  });

  it("takes over from a chat that is archived or deleted", () => {
    const chats = history();
    chats.record("a", said("hello"), false);
    chats.setActive("a");
    chats.archive("a", true);
    expect(chats.activeId()).toBe(chats.mainId());

    chats.setActive("a");
    chats.remove("a");
    expect(chats.activeId()).toBe(chats.mainId());
  });

  it("can't be archived, and is replaced when deleted", () => {
    const chats = history();
    const main = chats.mainId();
    chats.record(main, said("hello"), false);
    chats.setActive(main);
    expect(() => chats.archive(main, true)).toThrow(/can't be archived/);

    chats.remove(main);
    expect(chats.mainId()).not.toBe(main);
    expect(chats.activeId()).toBe(chats.mainId());
  });

  it("finds its own older messages; other chats leave theirs out", () => {
    const chats = history();
    const main = chats.mainId();
    chats.record(main, said("tomato soup"), false);
    chats.record("a", said("tomato salad"), false);
    const found = (from: string) =>
      new Set(chats.search("tomato", from).map((hit) => hit.chatId));
    expect(found(main)).toEqual(new Set([main, "a"]));
    expect(found("a")).toEqual(new Set([main]));
  });
});
