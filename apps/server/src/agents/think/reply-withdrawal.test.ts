import { describe, expect, it } from "vitest";

import { MAX_WITHDRAWN_IN_A_ROW, ReplyWithdrawal } from "./reply-withdrawal";

function started(id = "a") {
  const reply = new ReplyWithdrawal();
  reply.begin(id, true);
  reply.admit(id);
  return reply;
}

describe("ReplyWithdrawal", () => {
  it("withdraws a reply that has only reasoned so far", () => {
    const reply = started();
    reply.onChunk({ type: "reasoning-delta", text: "Hmm" });
    reply.onChunk({ type: "text-delta", text: "\n" });
    expect(reply.withdraw()).toBe("a");
    expect(reply.isWithdrawn("a")).toBe(true);
    expect(reply.withdraw()).toBeNull();
  });

  it("keeps a reply that has text or has reached for a tool", () => {
    for (const chunk of [
      { type: "text-delta", text: "Hi" },
      { type: "tool-input-start" },
      { type: "tool-call" }
    ]) {
      const reply = started();
      reply.onChunk(chunk);
      expect(reply.withdraw()).toBeNull();
    }
  });

  it("has nothing to withdraw once the turn is over", () => {
    const reply = started();
    reply.ended("a");
    expect(reply.withdraw()).toBeNull();
  });

  it("leaves turns no client message began alone", () => {
    const reply = new ReplyWithdrawal();
    reply.begin("task", false);
    expect(reply.withdraw()).toBeNull();
  });

  it("counts a withdrawn turn and its replacement once", () => {
    const reply = started();
    reply.withdraw();
    reply.settled();
    // A scheduled task in between doesn't use up the credit.
    expect(reply.begin("task", false)).toBe(false);
    expect(reply.begin("b", true)).toBe(true);
    reply.onChunk({ type: "text-delta", text: "Hi" });
    expect(reply.begin("c", true)).toBe(false);
  });

  it("gives no free turn for one that was over the limit", () => {
    const reply = new ReplyWithdrawal();
    reply.begin("a", true);
    reply.withdraw();
    reply.settled();
    expect(reply.begin("b", true)).toBe(false);
  });

  it("yields between steps to a connected client that waits", () => {
    const reply = started();
    const connected = (id: string) => id === "phone";
    expect(reply.yields(connected)).toBe(false);
    reply.waitFor("phone");
    expect(reply.yields(connected)).toBe(true);
    expect(reply.yields(() => false)).toBe(false);
    // Another client's messages are not this one's to take back.
    reply.stopWaiting("laptop");
    expect(reply.yields(connected)).toBe(true);
    reply.stopWaiting("phone");
    expect(reply.yields(connected)).toBe(false);
  });

  it("doesn't yield in the turn that answers what waited", () => {
    const reply = started();
    reply.waitFor("phone");
    reply.begin("b", true);
    expect(reply.yields(() => true)).toBe(false);
  });

  it("stops after a run of withdrawals until a reply gets through", () => {
    const reply = new ReplyWithdrawal();
    for (let i = 0; i < MAX_WITHDRAWN_IN_A_ROW; i++) {
      reply.begin(`${i}`, true);
      expect(reply.withdraw()).toBe(`${i}`);
    }
    reply.begin("last", true);
    expect(reply.withdraw()).toBeNull();
    reply.onChunk({ type: "text-delta", text: "Hi" });
    reply.begin("next", true);
    expect(reply.withdraw()).toBe("next");
  });
});
