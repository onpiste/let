import { describe, expect, it } from "vitest";

import { isTimeout } from "./timeout";

describe("isTimeout", () => {
  it("recognizes the rejection AbortSignal.timeout causes", async () => {
    const signal = AbortSignal.timeout(1);
    const error: unknown = await new Promise((resolve) => {
      signal.addEventListener("abort", () => resolve(signal.reason));
    });
    expect(isTimeout(error)).toBe(true);
  });

  it("leaves other failures alone", () => {
    expect(isTimeout(new Error("container exited"))).toBe(false);
    expect(isTimeout("TimeoutError")).toBe(false);
  });
});
