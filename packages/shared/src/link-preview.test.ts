import { describe, expect, it } from "vitest";

import { messageLinks, previewLinks } from "./link-preview";

describe("messageLinks", () => {
  it("finds bare links and drops sentence punctuation", () => {
    expect(
      messageLinks("See https://example.com/a?b=1, and http://x.org/y.")
    ).toEqual(["https://example.com/a?b=1", "http://x.org/y"]);
  });

  it("reads Markdown links and dedupes", () => {
    expect(
      messageLinks("[Docs](https://docs.dev/x) or https://docs.dev/x")
    ).toEqual(["https://docs.dev/x"]);
  });

  it("skips hosts without a dot and non-http schemes", () => {
    expect(
      messageLinks("http://localhost:3000 ftp://a.com mailto:a@b.c")
    ).toEqual([]);
  });
});

describe("previewLinks", () => {
  const many = "https://a.com https://b.com https://c.com https://d.com";

  it("keeps a user's first three links", () => {
    expect(previewLinks(many, "user")).toEqual([
      "https://a.com",
      "https://b.com",
      "https://c.com"
    ]);
  });

  it("shows none for a reply that cites many sources", () => {
    expect(previewLinks(many, "assistant")).toEqual([]);
    expect(previewLinks("Try https://a.com", "assistant")).toEqual([
      "https://a.com"
    ]);
  });
});
