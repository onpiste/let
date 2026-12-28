import { describe, expect, it } from "vitest";

import { chatPath } from "@runlet/shared";

import { reminderNotice, researchNotice } from "./notices";

describe("notices", () => {
  // A tap on the alert opens the reply in its chat (Push.open on iOS, sw.js).
  it("links a task's result to its message", () => {
    const path = chatPath("tasks", "m1");
    const notice = reminderNotice("Check the weather", "Sunny", path);
    expect(notice.push?.alert.path).toBe(path);
    expect(notice.event).toMatchObject({ type: "reminder", path });
  });

  it("links a research report to its message", () => {
    const path = chatPath("c1", "m2");
    const notice = researchNotice("Solar", true, path);
    expect(notice.push?.alert.path).toBe(path);
    expect(notice.event).toMatchObject({ type: "research", path });
  });

  it("leaves the path out when there is none", () => {
    const notice = reminderNotice("Check the weather", null);
    expect(notice.push?.alert).not.toHaveProperty("path");
  });
});
