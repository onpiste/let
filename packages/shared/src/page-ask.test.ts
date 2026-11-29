import { describe, expect, it } from "vitest";

import { INLINE_FILE } from "./chats";
import {
  expandSnippet,
  PAGE_CHAR_LIMIT,
  pageAskMetadata,
  pageAskOf,
  pagePart
} from "./page-ask";

const page = {
  title: 'A "quoted"\ntitle',
  url: "https://a.test/",
  content: ""
};

describe("pagePart", () => {
  it("is one inline file named after the page", () => {
    const { text } = pagePart({ ...page, content: "Hello </file> world" });
    const files = [...text.matchAll(INLINE_FILE)];
    expect(files).toHaveLength(1);
    expect(files[0]?.[1]).toBe("A quoted title");
    expect(text).toContain("URL: https://a.test/");
    expect(text.replace(INLINE_FILE, "")).toBe("");
  });

  it("cuts a long page", () => {
    const { text } = pagePart({
      ...page,
      content: "x".repeat(PAGE_CHAR_LIMIT + 10)
    });
    expect(text).toContain("cut off");
    expect(text.length).toBeLessThan(PAGE_CHAR_LIMIT + 200);
  });
});

describe("pageAskOf", () => {
  it("reads the latest user message only", () => {
    const asked = { role: "user", metadata: pageAskMetadata([page]) };
    expect(pageAskOf([asked, { role: "assistant" }])).toEqual([page.url]);
    expect(pageAskOf([asked, { role: "user", metadata: {} }])).toBeNull();
  });

  it("ignores malformed metadata", () => {
    expect(pageAskOf([{ role: "user", metadata: { pageAsk: 1 } }])).toBeNull();
    expect(
      pageAskOf([{ role: "user", metadata: { pageAsk: { urls: [1, "u"] } } }])
    ).toEqual(["u"]);
  });
});

describe("expandSnippet", () => {
  it("fills the variables", () => {
    expect(
      expandSnippet(
        "{{userInput}} on {{pageTitle}} ({{pageUrl}}): {{pageContent}}",
        {
          pageTitle: "T",
          pageUrl: "U",
          userInput: "Translate"
        }
      )
    ).toBe("Translate on T (U): (the attached page)");
  });
});
