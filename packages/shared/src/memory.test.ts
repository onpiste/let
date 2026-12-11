import { describe, expect, it } from "vitest";

import { checkMemoryContent, checkMemoryId, MEMORY_LENGTH } from "./memory";

describe("memory checks", () => {
  it("trims a memory and rejects empty or long ones", () => {
    expect(checkMemoryContent("  Likes tea ")).toBe("Likes tea");
    expect(() => checkMemoryContent("   ")).toThrow();
    expect(() => checkMemoryContent("x".repeat(MEMORY_LENGTH + 1))).toThrow();
    expect(() => checkMemoryContent(42)).toThrow();
  });

  it("accepts only positive integer ids", () => {
    expect(checkMemoryId(3)).toBe(3);
    expect(() => checkMemoryId(0)).toThrow();
    expect(() => checkMemoryId("3")).toThrow();
  });
});
