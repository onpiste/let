import { describe, expect, it } from "vitest";

import { chatGroup, groupChats } from "./chat-groups";

// Local times, so the tests hold in any time zone.
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour).getTime();
const now = at(7, 9);

describe("chatGroup", () => {
  it("buckets by calendar day, not by hours ago", () => {
    expect(chatGroup(at(7, 0), now)).toBe("today");
    // Late last night is under 24 hours ago but still yesterday.
    expect(chatGroup(at(6, 23), now)).toBe("yesterday");
    expect(chatGroup(at(1), now)).toBe("week");
    expect(chatGroup(new Date(2026, 10, 20).getTime(), now)).toBe("month");
    expect(chatGroup(new Date(2026, 9, 1).getTime(), now)).toBe("older");
  });

  it("treats a time slightly in the future as today", () => {
    expect(chatGroup(at(8, 1), now)).toBe("today");
  });
});

describe("groupChats", () => {
  const chat = (updatedAt: string) => ({ updatedAt });

  it("keeps newest-first order and splits it into runs", () => {
    const list = [
      chat(new Date(at(7)).toISOString()),
      chat(new Date(at(7, 8)).toISOString()),
      chat(new Date(at(6)).toISOString()),
      chat(new Date(at(2)).toISOString())
    ];
    expect(groupChats(list, now).map((g) => [g.group, g.chats.length])).toEqual(
      [
        ["today", 2],
        ["yesterday", 1],
        ["week", 1]
      ]
    );
  });

  it("puts an unreadable date with the chat before it", () => {
    const list = [chat(new Date(at(6)).toISOString()), chat("not a date")];
    expect(groupChats(list, now)).toEqual([
      { group: "yesterday", chats: list }
    ]);
  });
});
