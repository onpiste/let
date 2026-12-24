import { afterEach, describe, expect, it, vi } from "vitest";

import { evenly, topicsInTurn } from "./gather";
import { postStories } from "./posts";
import { findRss, parseRss } from "./rss";
import { groundedStories } from "./web";

// These reach `cloudflare:workers`, which only exists in workerd.
vi.mock("../log/logger", () => ({ log: { warn: vi.fn() } }));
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

describe("subscribed feeds", () => {
  const base = new URL("https://blog.example/atom.xml");

  it("reads Atom, with relative links and pictures in the text", () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><title>A blog</title>
      <link rel="self" href="https://blog.example/atom.xml"/>
      <entry><title type="html">New &amp;amp; shiny</title>
        <link rel="replies" href="/c"/><link rel="alternate" href="/post"/>
        <updated>2026-12-23T10:00:00Z</updated>
        <content type="html"><![CDATA[<p>Hello</p><img src="/a.png">]]></content>
      </entry></feed>`;
    expect(parseRss(xml, NOW, base)).toEqual([
      {
        title: "New & shiny",
        summary: "Hello",
        url: "https://blog.example/post",
        source: "A blog",
        image: "https://blog.example/a.png",
        publishedAt: "2026-12-23T10:00:00.000Z"
      }
    ]);
  });

  it("stays fast on a document that never closes its items", () => {
    const start = Date.now();
    expect(parseRss("<item ".repeat(150_000), NOW, base)).toEqual([]);
    expect(Date.now() - start).toBeLessThan(5000);
  });

  describe("finding one", () => {
    afterEach(() => vi.unstubAllGlobals());
    const pages = (all: Record<string, Response>) =>
      vi.stubGlobal(
        "fetch",
        vi.fn(
          async (url: URL) => all[url.href] ?? new Response("", { status: 404 })
        )
      );

    it("follows a web page to the feed it names", async () => {
      pages({
        "https://a.example/": new Response(null, {
          status: 301,
          headers: { Location: "https://www.a.example/" }
        }),
        "https://www.a.example/": new Response(
          `<html><head><link rel="alternate" type="application/rss+xml" href="/feed"></head></html>`
        )
      });
      expect(await findRss("https://a.example/")).toBe(
        "https://www.a.example/feed"
      );
    });

    it("refuses pages without one and private addresses", async () => {
      pages({
        "https://a.example/": new Response("<html></html>"),
        "https://b.example/": new Response(null, {
          status: 302,
          headers: { Location: "http://169.254.169.254/" }
        })
      });
      await expect(findRss("https://a.example/")).rejects.toThrow("no RSS");
      await expect(findRss("https://b.example/")).rejects.toThrow("public");
    });
  });
});

describe("posts from the user's browser", () => {
  /** A post id on X for a time: its first bits are the milliseconds. */
  const tweet = (time: number) =>
    `https://x.com/ada/status/${(BigInt(time - 1_288_834_974_657) << 22n).toString()}`;

  it("takes the time from the id, and drops old posts", () => {
    const stories = postStories(
      "x",
      [
        {
          url: `${tweet(NOW - 60_000)}?s=20`,
          author: "Ada @ada",
          text: "Hi\n there"
        },
        { url: tweet(NOW - 9 * 86_400_000), author: "Ada", text: "Old" }
      ],
      NOW
    );
    expect(stories).toEqual([
      {
        title: "Hi there",
        summary: "Hi there",
        url: tweet(NOW - 60_000),
        source: "X · Ada @ada",
        image: null,
        publishedAt: "2026-12-23T23:59:00.000Z"
      }
    ]);
  });

  it("keeps nothing that isn't a post on the site", () => {
    const bad = [
      null,
      { url: "https://x.com.evil.example/ada/status/1234567890123", text: "a" },
      { url: "javascript:alert(1)", text: "a" },
      { url: "https://x.com/ada", text: "a" },
      { url: tweet(NOW), text: 5 }
    ];
    expect(postStories("x", bad, NOW)).toEqual([]);
    expect(postStories("x", "nonsense", NOW)).toEqual([]);
  });
});

describe("sharing out a refresh", () => {
  it("searches the sites for every topic in turn", () => {
    const topics = ["a", "b", "c", "d", "e"];
    const turns = [0, 1, 2, 3, 4].flatMap((n) =>
      topicsInTurn(topics, n * 6 * 60 * 60 * 1000)
    );
    expect(new Set(turns)).toEqual(new Set(topics));
    expect(turns).toHaveLength(15);
  });

  it("gives every source a share", () => {
    const from = (topic: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        topic,
        title: `${topic}${i}`,
        summary: "",
        url: "",
        source: "",
        image: null,
        publishedAt: null
      }));
    const chosen = evenly([...from("a", 9), ...from("b", 1)], 4);
    expect(chosen.map((s) => s.title)).toEqual(["a0", "b0", "a1", "a2"]);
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
