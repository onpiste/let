import { describe, expect, it } from "vitest";

import { cronRepeat, TASK_TITLE_LENGTH, taskTitle } from "./tasks";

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

  it("doesn't cut a URL or a number at its dot", () => {
    expect(taskTitle(undefined, "生成 https://github.com/a/b 周报。发我")).toBe(
      "生成 https://github.com/a/b 周报"
    );
    expect(taskTitle(undefined, "Tell me if ETH drops 2.5%. Now")).toBe(
      "Tell me if ETH drops 2.5%"
    );
  });

  it("clips a long title", () => {
    const title = taskTitle(undefined, "a".repeat(100));
    expect(title).toHaveLength(TASK_TITLE_LENGTH);
    expect(title.endsWith("…")).toBe(true);
  });
});

// Keep in step with `TaskRepeatTests` in ChatStoreTests.swift.
describe("cronRepeat", () => {
  const PST = -8 * 60;

  it("names a daily run and its local time", () => {
    expect(cronRepeat("30 14 * * *", PST)).toEqual({
      text: "Every day",
      minutes: 6 * 60 + 30
    });
  });

  it("moves weekdays with the time zone", () => {
    expect(cronRepeat("30 14 * * 1-5", PST)?.text).toBe("Weekdays");
    // 03:00 UTC on Tuesday to Saturday is the evening before in California.
    expect(cronRepeat("0 3 * * 2-6", PST)).toEqual({
      text: "Weekdays",
      minutes: 19 * 60
    });
    expect(cronRepeat("0 20 * * 0", 8 * 60)?.text).toBe("Every Monday");
    expect(cronRepeat("0 9 * * MON,wed,5", 0)?.text).toBe("Mon, Wed, Fri");
    expect(cronRepeat("0 9 * * 7", 0)?.text).toBe("Every Sunday");
    expect(cronRepeat("0 9 * * 0-7", 0)?.text).toBe("Every day");
  });

  it("names a monthly run", () => {
    expect(cronRepeat("0 9 1 * *", 0)?.text).toBe("Every month");
  });

  it("gives up on anything it can't say simply", () => {
    for (const cron of [
      "*/5 * * * *",
      "0 9,18 * * *",
      "0 9 1 1 *",
      "0 9 1 * 1",
      "0 9 * * 1-5/2",
      "0 0 9 * * *",
      "0 24 * * *",
      ""
    ]) {
      expect(cronRepeat(cron, 0)).toBeNull();
    }
  });
});
