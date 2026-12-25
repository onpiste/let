import { describe, expect, it } from "vitest";

import { chatsMarkdown, type LoadedChat } from "./chats-markdown";

function chat(id: string, fields: Partial<LoadedChat>): LoadedChat {
  return {
    id,
    title: id,
    tasks: false,
    updatedAt: null,
    pinned: false,
    archived: false,
    messages: [
      { id: `${id}-1`, role: "user", parts: [{ type: "text", text: "Hi" }] }
    ],
    ...fields
  };
}

async function* from(...chats: LoadedChat[]) {
  yield* chats;
}

describe("chatsMarkdown", () => {
  it("writes every chat, newest first, archived ones marked", async () => {
    const text = await chatsMarkdown(
      from(
        chat("Old", { updatedAt: "2026-01-02T10:00:00.000Z", archived: true }),
        chat("", {}),
        chat("New", { updatedAt: "2026-03-04T10:00:00.000Z" })
      )
    );
    expect(text).toBe(
      [
        "# New\n\n*2026-03-04*\n\n### You\n\nHi\n",
        "# Old\n\n*2026-01-02 · Archived*\n\n### You\n\nHi\n",
        "# Untitled chat\n\n### You\n\nHi\n"
      ].join("\n---\n\n")
    );
  });

  it("says so when there are no chats", async () => {
    expect(await chatsMarkdown(from())).toBe("No chats yet.\n");
  });
});
