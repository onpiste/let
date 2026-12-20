import { describe, expect, it, vi } from "vitest";

import { resetByDeploy } from "./turn-errors";

// The logger reaches `cloudflare:workers`, which only exists in workerd.
vi.mock("../../log/logger", () => ({ log: {} }));

describe("resetByDeploy", () => {
  // The error from issue #64, raised by Think's stream recovery.
  it("recognizes the reset a deploy causes", () => {
    const error = new Error(
      "Durable Object reset because its code was updated."
    );
    expect(resetByDeploy(error)).toBe(true);
  });

  it("leaves other failures alone", () => {
    expect(resetByDeploy(new Error("boom"))).toBe(false);
    expect(resetByDeploy("Durable Object reset")).toBe(false);
    expect(resetByDeploy(undefined)).toBe(false);
  });
});
