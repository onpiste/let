import { describe, expect, it } from "vitest";

import {
  ASK_USER_LIMITS,
  askUserAnswerText,
  askUserInput,
  askUserOutput
} from "./ask-user";

describe("askUserInput", () => {
  it("waits for a question", () => {
    expect(askUserInput(undefined)).toBeNull();
    expect(askUserInput({ options: [{ label: "A" }] })).toBeNull();
    expect(askUserInput({ question: "  " })).toBeNull();
  });

  it("keeps well-formed options and drops the rest", () => {
    const input = askUserInput({
      question: " Which city? ",
      options: [
        { label: "Paris", description: "Spring" },
        { label: "Paris" },
        { label: "" },
        "Rome",
        { label: "Rome", description: 3 }
      ],
      multiSelect: "yes"
    });
    expect(input).toEqual({
      question: "Which city?",
      options: [{ label: "Paris", description: "Spring" }, { label: "Rome" }],
      multiSelect: false
    });
  });

  it("caps the number of options", () => {
    const options = Array.from({ length: 10 }, (_, i) => ({ label: `${i}` }));
    expect(askUserInput({ question: "?", options })?.options).toHaveLength(
      ASK_USER_LIMITS.options
    );
  });
});

describe("askUserOutput", () => {
  const single = { question: "?", options: [{ label: "A" }, { label: "B" }] };

  it("keeps one offered label for a single choice", () => {
    expect(
      askUserOutput({ ...single, multiSelect: false }, ["X", "B", "A"], "")
    ).toEqual({ answers: ["B"] });
  });

  it("keeps several for a multi choice, with the typed answer", () => {
    expect(
      askUserOutput({ ...single, multiSelect: true }, ["A", "B"], "  both ")
    ).toEqual({ answers: ["A", "B"], other: "both" });
  });

  it("is null with nothing to send", () => {
    expect(askUserOutput({ ...single, multiSelect: false }, [], " ")).toBe(
      null
    );
  });
});

describe("askUserAnswerText", () => {
  it("joins the picks and the typed answer", () => {
    expect(askUserAnswerText({ answers: ["A", 2, "B"], other: "c" })).toBe(
      "A, B, c"
    );
    expect(askUserAnswerText("nope")).toBe("");
  });
});
