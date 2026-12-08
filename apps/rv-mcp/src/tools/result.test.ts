import { describe, expect, it } from "vitest";

import { cards } from "./result";

describe("cards", () => {
  const items = [
    { id: "a", name: "A", photos: ["a1", "a2", "a3"] },
    { id: "b", name: "B", photos: [] }
  ];
  const result = cards({ total: 2 }, "results", items);

  it("keeps photo lists out of what the model reads", () => {
    const text =
      result.content[0]?.type === "text" ? result.content[0].text : "";
    expect(text).not.toContain("a2");
    expect(JSON.stringify(result.structuredContent)).not.toContain("a2");
    expect(result.structuredContent).toEqual({
      total: 2,
      results: [
        { id: "a", name: "A", photo: "a1" },
        { id: "b", name: "B" }
      ]
    });
  });

  it("gives the widget every photo, by item id", () => {
    // oxlint-disable-next-line no-underscore-dangle -- `_meta` is the MCP spec's field name.
    expect(result._meta).toEqual({ photos: { a: ["a1", "a2", "a3"], b: [] } });
  });
});
