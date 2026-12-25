import { describe, expect, it } from "vitest";

import { decodeEntities } from "./page-meta";
import { isPublicUrl } from "./public-fetch";

describe("isPublicUrl", () => {
  it("allows public http(s) sites", () => {
    expect(isPublicUrl(new URL("https://example.com/a"))).toBe(true);
    expect(isPublicUrl(new URL("http://news.ycombinator.com"))).toBe(true);
  });

  it("refuses local names, IP literals and other schemes", () => {
    for (const link of [
      "http://localhost:8787",
      "http://printer.local",
      "http://127.0.0.1",
      "http://169.254.169.254/latest",
      "http://[::1]/",
      "https://user:pw@example.com",
      "ftp://example.com"
    ]) {
      expect(isPublicUrl(new URL(link))).toBe(false);
    }
  });
});

describe("decodeEntities", () => {
  it("decodes named and numeric entities", () => {
    expect(decodeEntities("Tom &amp; Jerry &#8212; &#x4E2D;&quot;")).toBe(
      'Tom & Jerry — 中"'
    );
    expect(decodeEntities("&bogus;")).toBe("&bogus;");
  });
});
