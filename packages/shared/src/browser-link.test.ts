import { describe, expect, it } from "vitest";

import { screenshotOf } from "./browser-link";

describe("screenshotOf", () => {
  it("reads a JPEG screenshot", () => {
    const shot = { mediaType: "image/jpeg", data: "AQID" };
    expect(screenshotOf(shot)).toEqual(shot);
  });

  it("ignores anything else", () => {
    expect(screenshotOf("text")).toBeNull();
    expect(screenshotOf(null)).toBeNull();
    expect(screenshotOf({ mediaType: "image/png", data: "AQID" })).toBeNull();
    expect(screenshotOf({ mediaType: "image/jpeg", data: "" })).toBeNull();
  });
});
