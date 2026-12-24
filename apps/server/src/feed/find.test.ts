import { describe, expect, it, vi } from "vitest";

import { parseRss } from "./rss";
import { groundedStories } from "./web";

// Reaches `cloudflare:workers`, which only exists in workerd.
vi.mock("../tools/web-search", () => ({ groundedAnswer: vi.fn() }));

const NOW = Date.parse("2026-12-24T00:00:00Z");

function rss(items: string) {
  return `<?xml version="1.0"?><rss><channel><title>News</title><link>https://www.bing.com/</link>${items}</channel></rss>`;
}

describe("news RSS", () => {
  it("reads a story and unwraps the click counter's link", () => {
    const [story] = parseRss(
      rss(`<item><title>A &amp; B merge</title>
        <link>http://www.bing.com/news/apiclick.aspx?ref=x&amp;url=https%3a%2f%2fnews.example.com%2fa%3fid%3d1&amp;c=2</link>
        <description>They &lt;b&gt;merged&lt;/b&gt;.</description>
        <pubDate>Wed, 23 Dec 2026 23:05:59 GMT</pubDate>
        <News:Source>Example</News:Source>
        <News:Image>http://www.bing.com/th?id=1&amp;pid=News</News:Image></item>`),
      NOW
    );
    expect(story).toEqual({
      title: "A & B merge",
      summary: "They merged .",
      url: "https://news.example.com/a?id=1",
      source: "Example",
      image: "https://www.bing.com/th?id=1&pid=News",
      publishedAt: "2026-12-23T23:05:59.000Z"
    });
  });

  it("drops old stories and links that aren't public pages", () => {
    const item = (link: string, date: string) =>
      `<item><title><![CDATA[T]]></title><link>${link}</link><pubDate>${date}</pubDate></item>`;
    const stories = parseRss(
      rss(
        item("https://a.example.com/", "Tue, 01 Dec 2026 00:00:00 GMT") +
          item("javascript:alert(1)", "Wed, 23 Dec 2026 00:00:00 GMT") +
          item("http://127.0.0.1/", "Wed, 23 Dec 2026 00:00:00 GMT") +
          item("https://b.example.com/x", "Wed, 23 Dec 2026 00:00:00 GMT")
      ),
      NOW
    );
    expect(stories.map((s) => s.url)).toEqual(["https://b.example.com/x"]);
    expect(stories[0]?.source).toBe("b.example.com");
  });
});

describe("grounded search", () => {
  it("keeps only the lines a source backs up", () => {
    const stories = groundedStories({
      text: "1. **X ships 2.0** :: It came out on Monday.\nMade up :: Nobody said this.\nNo separator",
      sources: [null, { uri: "https://g.example/r", title: "x.com" }],
      supports: [{ text: "It came out on Monday.", source: 1 }]
    });
    expect(stories).toEqual([
      {
        title: "X ships 2.0",
        summary: "It came out on Monday.",
        url: "https://g.example/r",
        source: "x.com",
        image: null,
        publishedAt: null
      }
    ]);
  });
});
