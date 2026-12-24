import { describe, expect, it } from "vitest";

import { isSendEcho } from "./send-echo";

const sent = { text: "明天早上提醒我开会", at: 1000 };

describe("isSendEcho", () => {
  it.each([
    "明天早上提醒我开会",
    "明天早上提醒我开会。",
    "明天早上提醒我开会 好"
  ])("catches dictation writing the message back: %s", (next) => {
    expect(isSendEcho(sent, "", next, 2500)).toBe(true);
  });

  it("ignores case, punctuation and a revised ending", () => {
    const english = { text: "remind me to call mum tomorrow", at: 0 };
    expect(
      isSendEcho(english, "", "Remind me to call Mum tomorrows.", 500)
    ).toBe(true);
    expect(isSendEcho(english, "", "Remind me to call Mum, today", 500)).toBe(
      false
    );
  });

  it("leaves the next message alone", () => {
    expect(isSendEcho(sent, "", "明", 1200)).toBe(false);
    expect(isSendEcho(sent, "", "谢谢", 1200)).toBe(false);
    expect(isSendEcho({ text: "yes", at: 0 }, "", "yet", 500)).toBe(false);
    expect(isSendEcho({ text: "1", at: 0 }, "", "1", 500)).toBe(false);
  });

  it("only looks at an emptied box, shortly after a send", () => {
    expect(isSendEcho(null, "", sent.text, 1200)).toBe(false);
    expect(isSendEcho(sent, "明", sent.text, 1200)).toBe(false);
    expect(isSendEcho(sent, "", sent.text, 5000)).toBe(false);
  });
});
