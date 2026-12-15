import { describe, expect, it } from "vitest";

import {
  ARTIFACT_LIMITS,
  artifactDocument,
  artifactFileName,
  artifactHistory,
  artifactOf,
  normalizeArtifact
} from "./artifacts";

const page = { title: "  Budget\n2027 ", kind: "html", content: "<p>Hi</p>" };

describe("normalizeArtifact", () => {
  it("keeps a valid artifact, with its title on one line", () => {
    expect(normalizeArtifact(page)).toEqual({
      title: "Budget 2027",
      kind: "html",
      content: "<p>Hi</p>"
    });
  });

  it("rejects a missing title, unknown kind or empty content", () => {
    expect(() => normalizeArtifact({ ...page, title: " " })).toThrow();
    expect(() => normalizeArtifact({ ...page, kind: "pdf" })).toThrow();
    expect(() => normalizeArtifact({ ...page, content: "\n" })).toThrow();
    expect(() => normalizeArtifact(null)).toThrow();
  });

  it("rejects content over the limit", () => {
    const content = "x".repeat(ARTIFACT_LIMITS.content + 1);
    expect(() => normalizeArtifact({ ...page, content })).toThrow();
  });
});

describe("artifactOf", () => {
  it("is null for input still streaming in", () => {
    expect(artifactOf({ title: "Budget" })).toBeNull();
    expect(artifactOf(undefined)).toBeNull();
  });
});

describe("artifactDocument", () => {
  it("shows HTML as written and wraps an SVG in a page", () => {
    const html = normalizeArtifact(page);
    expect(artifactDocument(html)).toBe("<p>Hi</p>");
    const svg = artifactDocument({ ...html, kind: "svg", content: "<svg/>" });
    expect(svg).toMatch(/^<!doctype html>/);
    expect(svg).toContain("<body><svg/></body>");
  });
});

describe("artifactFileName", () => {
  it("slugs the title and adds the kind's extension", () => {
    const artifact = { title: "Q3 Report: Café!", kind: "markdown" } as const;
    expect(artifactFileName({ ...artifact, content: "#" })).toBe(
      "q3-report-café.md"
    );
    expect(
      artifactFileName({ title: "***", kind: "svg", content: "<svg/>" })
    ).toBe("artifact.svg");
  });
});

describe("artifactHistory", () => {
  const call = (id: string, title: string, content: string, state = "") => ({
    type: "tool-createArtifact",
    toolCallId: id,
    state: state || "output-available",
    input: { title, kind: "html", content }
  });

  it("groups calls with the same title as versions, oldest first", () => {
    const history = artifactHistory([
      { parts: [{ type: "text" }, call("a", "Game", "v1")] },
      { parts: [call("b", "Chart", "c1"), call("c", "game", "v2")] },
      { parts: [call("d", "Game", "bad", "output-error")] }
    ]);
    expect(history.c?.index).toBe(1);
    expect(history.a?.versions.map((v) => v.content)).toEqual(["v1", "v2"]);
    expect(history.b).toEqual({ versions: [expect.anything()], index: 0 });
    expect(history.d).toBeUndefined();
  });
});
