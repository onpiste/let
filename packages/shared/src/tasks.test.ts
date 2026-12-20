import { describe, expect, it } from "vitest";

import { TASK_TITLE_LENGTH, taskTitle } from "./tasks";

describe("taskTitle", () => {
  it("uses the title the assistant gave", () => {
    expect(taskTitle("  Weather  ", "Look up the weather and tell me")).toBe(
      "Weather"
    );
  });

  it("falls back to the instruction's first sentence", () => {
    expect(taskTitle(undefined, "Remind the user to call Mom. Be kind.")).toBe(
      "Remind the user to call Mom"
    );
    expect(taskTitle("", "提醒用户喝水。每次都要温柔")).toBe("提醒用户喝水");
  });

  it("clips a long title", () => {
    const title = taskTitle(undefined, "a".repeat(100));
    expect(title).toHaveLength(TASK_TITLE_LENGTH);
    expect(title.endsWith("…")).toBe(true);
  });
});
