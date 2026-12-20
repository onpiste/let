import { describe, expect, it } from "vitest";

import { DEFAULT_PERSONA, normalizePersona, renderPersona } from "./persona";
import { applySettingsPatch, DEFAULT_SETTINGS } from "./settings";

describe("persona", () => {
  it("stores the default persona as empty", () => {
    expect(normalizePersona(` ${DEFAULT_PERSONA}\n`)).toBe("");
    expect(normalizePersona("  You are a pirate. ")).toBe("You are a pirate.");
  });

  it("fills in the name, falling back to the default", () => {
    expect(renderPersona("", "Ada")).toBe(
      DEFAULT_PERSONA.replace("{name}", "Ada")
    );
    expect(renderPersona("I am {name}, call me {name}.", "Ada")).toBe(
      "I am Ada, call me Ada."
    );
  });

  it("is validated by applySettingsPatch", () => {
    expect(
      applySettingsPatch(DEFAULT_SETTINGS, { persona: DEFAULT_PERSONA }).persona
    ).toBe("");
    expect(() =>
      applySettingsPatch(DEFAULT_SETTINGS, { persona: "x".repeat(2001) })
    ).toThrow(/persona is too long/);
  });
});
