import { describe, expect, it } from "vitest";

import { chatPath, chatTargetFromPath } from "./chat-path";

describe("chat paths", () => {
  it("round-trips a chat and a message", () => {
    expect(chatPath("c1", "m1")).toBe("/chats/c1/m1");
    expect(chatTargetFromPath(chatPath("c1", "m1"))).toEqual({
      chatId: "c1",
      messageId: "m1"
    });
  });

  it("opens a chat without a message", () => {
    expect(chatTargetFromPath(chatPath("c1"))).toEqual({
      chatId: "c1",
      messageId: null
    });
  });

  it("escapes ids that hold a slash", () => {
    expect(chatTargetFromPath(chatPath("a/b", "x y"))).toEqual({
      chatId: "a/b",
      messageId: "x y"
    });
  });

  it("ignores other paths", () => {
    expect(chatTargetFromPath("/")).toBeNull();
    expect(chatTargetFromPath("/inbox/3")).toBeNull();
    expect(chatTargetFromPath("/chats/")).toBeNull();
    expect(chatTargetFromPath("/chats/%E0")).toBeNull();
  });
});
