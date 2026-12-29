import { describe, expect, it } from "vitest";

import {
  activityEntries,
  partPlace,
  pendingApprovals,
  shownInChat,
  workingUnseen
} from "./activity";

const text = (value: string) => ({ type: "text", text: value });
const thought = { type: "reasoning", text: "Hmm" };
const tool = (
  name: string,
  state = "output-available"
): { type: string; state: string; text?: string } => ({
  type: `tool-${name}`,
  state
});

describe("partPlace", () => {
  it("keeps answers in the chat and thinking and routine tools out", () => {
    expect(partPlace(text("Hi"))).toBe("chat");
    expect(partPlace(thought)).toBe("activity");
    expect(partPlace(tool("searchWeb"))).toBe("activity");
    expect(partPlace({ type: "dynamic-tool", toolName: "x" })).toBe("activity");
    expect(partPlace({ type: "step-start" })).toBeNull();
    expect(partPlace(text(" "))).toBeNull();
  });

  it("keeps what the user must see or act on in the chat", () => {
    expect(partPlace(tool("runCommand", "approval-requested"))).toBe("chat");
    expect(partPlace(tool("runCommand", "approval-responded"))).toBe(
      "activity"
    );
    expect(partPlace(tool("askUser", "input-available"))).toBe("chat");
    expect(partPlace(tool("sendEmail"))).toBe("chat");
    expect(partPlace(tool("createArtifact"))).toBe("chat");
    expect(partPlace(tool("createArtifact", "output-error"))).toBe("activity");
    expect(partPlace(tool("browserScreenshot"))).toBe("chat");
    expect(partPlace(tool("browserScreenshot", "input-available"))).toBe(
      "activity"
    );
  });
});

describe("shownInChat", () => {
  it("hides activity beside an answer", () => {
    const parts = [thought, tool("searchWeb"), text("Done")];
    expect(shownInChat(parts, true)).toEqual([false, false, true]);
  });

  it("shows activity only once a reply settled with nothing else", () => {
    const parts = [{ type: "step-start" }, tool("searchWeb")];
    expect(shownInChat(parts, false)).toEqual([false, false]);
    expect(shownInChat(parts, true)).toEqual([false, true]);
  });
});

describe("workingUnseen", () => {
  it("is true until the chat itself is moving", () => {
    expect(workingUnseen([])).toBe(true);
    expect(workingUnseen([thought])).toBe(true);
    expect(workingUnseen([text("Let me look"), tool("searchWeb")])).toBe(true);
    expect(workingUnseen([tool("searchWeb"), text("It")])).toBe(false);
    // An empty text part opens before its first token.
    expect(workingUnseen([tool("searchWeb"), text("")])).toBe(true);
    expect(workingUnseen([tool("createArtifact", "input-streaming")])).toBe(
      false
    );
    expect(workingUnseen([tool("createArtifact")])).toBe(true);
  });
});

describe("pendingApprovals", () => {
  it("lists what the latest reply waits for", () => {
    const ask = tool("runCommand", "approval-requested");
    const reply = { id: "a", role: "assistant", parts: [thought, ask] };
    expect(pendingApprovals([reply])).toEqual([ask]);
    // Passed by: the user went on without answering.
    const next = { id: "u", role: "user", parts: [text("Never mind")] };
    expect(pendingApprovals([reply, next])).toEqual([]);
  });
});

describe("activityEntries", () => {
  it("lists the newest reply first, under what it answers", () => {
    const at = Date.UTC(2026, 11, 29);
    const entries = activityEntries<{
      type: string;
      text?: string;
      filename?: string;
    }>([
      { id: "a0", role: "assistant", parts: [thought] },
      {
        id: "u1",
        role: "user",
        parts: [text('<file name="a.txt">\nA\n</file>\nRead this\nplease')]
      },
      {
        id: "a1",
        role: "assistant",
        parts: [thought, text("Ok")],
        metadata: { createdAt: at }
      },
      { id: "u2", role: "user", parts: [text("Thanks")] },
      { id: "a2", role: "assistant", parts: [text("Sure")] },
      {
        id: "u3",
        role: "user",
        parts: [{ type: "file", filename: "map.png" }]
      },
      { id: "a3", role: "assistant", parts: [tool("searchWeb")] }
    ]);
    expect(entries.map((e) => [e.id, e.title])).toEqual([
      ["a3", "map.png"],
      ["a1", "Read this"],
      ["a0", "Background work"]
    ]);
    expect(entries[1]?.steps).toEqual([thought]);
    expect(entries[1]?.updatedAt).toBe(new Date(at).toISOString());
  });
});
