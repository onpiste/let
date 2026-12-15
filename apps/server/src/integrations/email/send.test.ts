import { describe, expect, it } from "vitest";

import { unverifiedDestination } from "./send";

describe("unverifiedDestination", () => {
  // The binding's error when Email Sending is off for the domain.
  it("recognizes a recipient Email Routing won't deliver to", () => {
    const error = new Error("destination address is not a verified address");
    expect(unverifiedDestination(error)).toBe(true);
  });

  it("leaves other sending failures alone", () => {
    expect(unverifiedDestination(new Error("internal error"))).toBe(false);
  });
});
