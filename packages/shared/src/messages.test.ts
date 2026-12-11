import { describe, expect, it } from "vitest";

import { checkChatChanges, editedParts } from "./chats";
import {
  chatMarkdown,
  checkChatModel,
  deletedIds,
  messageFeedback,
  speakableText,
  versionStep
} from "./messages";

describe("deletedIds", () => {
  const chat = [
    { id: "u1", role: "user" },
    { id: "a1", role: "assistant" },
    { id: "u2", role: "user" },
    { id: "a2", role: "assistant" },
    { id: "a3", role: "assistant" }
  ];

  it("takes a question with its replies", () => {
    expect(deletedIds(chat, "u2")).toEqual(["u2", "a2", "a3"]);
    expect(deletedIds(chat, "u1")).toEqual(["u1", "a1"]);
  });

  it("takes a reply alone", () => {
    expect(deletedIds(chat, "a2")).toEqual(["a2"]);
  });

  it("takes nothing for an unknown id", () => {
    expect(deletedIds(chat, "x")).toEqual([]);
  });
});

describe("versionStep", () => {
  it("steps between siblings and stops at the ends", () => {
    expect(versionStep(["a", "b", "c"], "b", -1)).toBe("a");
    expect(versionStep(["a", "b", "c"], "b", 1)).toBe("c");
    expect(versionStep(["a", "b", "c"], "c", 1)).toBeNull();
    expect(versionStep(["a", "b"], "z", 1)).toBeNull();
  });
});

describe("messageFeedback", () => {
  it("reads only known values", () => {
    expect(messageFeedback({ metadata: { feedback: "good" } })).toBe("good");
    expect(messageFeedback({ metadata: { feedback: "meh" } })).toBeUndefined();
    expect(messageFeedback({})).toBeUndefined();
  });
});

describe("checkChatModel", () => {
  it("accepts a known provider and clears with null", () => {
    expect(checkChatModel({ provider: "openai", model: " gpt-5.5 " })).toEqual({
      provider: "openai",
      model: "gpt-5.5"
    });
    expect(checkChatModel(null)).toBeNull();
  });

  it("refuses anything else", () => {
    expect(() => checkChatModel({ provider: "x", model: "m" })).toThrow();
    expect(() => checkChatModel({ provider: "openai", model: "" })).toThrow();
    expect(() => checkChatModel("gpt")).toThrow();
  });
});

describe("editedParts keep", () => {
  const parts = [
    { type: "file", filename: "a.png" },
    { type: "text", text: '<file name="b.txt">\nB\n</file>\nhello' },
    { type: "file", filename: "c.pdf" }
  ];

  it("keeps every file by default", () => {
    expect(editedParts(parts, "hi")).toHaveLength(4);
  });

  it("keeps only the listed files, counted in order", () => {
    const out = editedParts(parts, "hi", [1]);
    expect(out).toEqual([
      { type: "text", text: '<file name="b.txt">\nB\n</file>\n' },
      { type: "text", text: "hi" }
    ]);
    expect(editedParts(parts, "", [0, 2])).toEqual([parts[0], parts[2]]);
  });
});

describe("chatMarkdown", () => {
  it("writes turns with attachments by name", () => {
    const md = chatMarkdown(
      "Trip",
      [
        {
          role: "user",
          parts: [
            { type: "file", filename: "map.png" },
            { type: "text", text: "Where?" }
          ]
        },
        { role: "assistant", parts: [{ type: "tool-x" }] },
        { role: "assistant", parts: [{ type: "text", text: "**Here**" }] }
      ],
      { user: "You", assistant: "Cot" }
    );
    expect(md).toBe(
      "# Trip\n\n### You\n\n📎 map.png\n\nWhere?\n\n### Cot\n\n**Here**\n"
    );
  });
});

describe("speakableText", () => {
  it("drops Markdown marks, code and links' targets", () => {
    const text = speakableText(
      "## Title\n\nSee [the docs](https://x.y) and **bold** `code`.\n\n```js\nx()\n```\n- one"
    );
    expect(text).toBe("Title\nSee the docs and bold code.\none");
  });
});

describe("checkChatChanges", () => {
  it("keeps only boolean flags", () => {
    expect(checkChatChanges({ pinned: true })).toEqual({ pinned: true });
    expect(checkChatChanges({ archived: false, x: 1 })).toEqual({
      archived: false
    });
    expect(() => checkChatChanges({ pinned: "yes" })).toThrow();
    expect(() => checkChatChanges(null)).toThrow();
  });
});
