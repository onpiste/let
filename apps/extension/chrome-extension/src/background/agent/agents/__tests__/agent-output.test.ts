import { describe, expect, it } from "vitest";

import { expandAgentOutputCalls } from "../agent-output";

describe("expandAgentOutputCalls", () => {
  it("turns an AgentOutput pseudo-call into the actions it names", () => {
    const calls = expandAgentOutputCalls([
      {
        id: "c1",
        type: "function",
        function: {
          name: "AgentOutput",
          arguments: JSON.stringify({
            current_state: { next_goal: "click" },
            action: [{ click_element: { index: 3 } }, { done: { text: "ok" } }]
          })
        }
      }
    ]);
    expect(calls.map((c) => c.function.name)).toEqual([
      "click_element",
      "done"
    ]);
    expect(JSON.parse(calls[0]?.function.arguments ?? "")).toEqual({
      index: 3
    });
  });

  it("leaves real tool calls and unparseable ones alone", () => {
    const real = {
      id: "c2",
      type: "function" as const,
      function: { name: "go_back", arguments: "{}" }
    };
    const broken = {
      id: "c3",
      type: "function" as const,
      function: { name: "AgentOutput", arguments: "{not json" }
    };
    expect(expandAgentOutputCalls([real, broken])).toEqual([real, broken]);
  });
});
