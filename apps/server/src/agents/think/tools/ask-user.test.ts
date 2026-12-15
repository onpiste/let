import type { UIMessage } from "ai";
import { describe, expect, it } from "vitest";

import { unansweredQuestion } from "./ask-user";

type Part = UIMessage["parts"][number];

describe("unansweredQuestion", () => {
  it("turns a question the user passed by into its text", () => {
    const part = {
      type: "tool-askUser",
      toolCallId: "c1",
      state: "input-available",
      input: {
        question: "Which city?",
        options: [{ label: "Paris" }, { label: "Rome" }]
      }
    } as Part;
    expect(unansweredQuestion(part)).toEqual({
      type: "text",
      text: "Which city?\n\n- Paris\n- Rome"
    });
  });

  it("leaves other tools to the default repair", () => {
    const part = {
      type: "tool-runCommand",
      toolCallId: "c2",
      state: "input-available",
      input: { command: "ls" }
    } as Part;
    expect(unansweredQuestion(part)).toBeNull();
  });
});
