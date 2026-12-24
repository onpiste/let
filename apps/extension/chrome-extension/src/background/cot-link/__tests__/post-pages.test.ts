// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import {
  collectXiaohongshuPosts,
  collectXPosts,
  postsUrl
} from "../post-pages";

afterEach(() => {
  document.body.innerHTML = "";
});

describe("the pages posts are read from", () => {
  const now = Date.parse("2026-12-24T08:00:00Z");

  it("asks X for the accounts followed, or a recent topic", () => {
    const home = new URL(postsUrl({ site: "x", query: null }, now));
    expect(home.searchParams.get("q")).toContain("filter:follows");
    const topic = new URL(postsUrl({ site: "x", query: "AI & 大模型" }, now));
    expect(topic.searchParams.get("q")).toBe(
      "AI & 大模型 since:2026-12-17 -filter:replies"
    );
  });

  it("asks Xiaohongshu for its home page, or a search", () => {
    expect(postsUrl({ site: "xiaohongshu", query: null }, now)).toBe(
      "https://www.xiaohongshu.com/explore"
    );
    const search = new URL(
      postsUrl({ site: "xiaohongshu", query: "咖啡" }, now)
    );
    expect(search.searchParams.get("keyword")).toBe("咖啡");
  });
});

describe("reading posts off a page", () => {
  it("reads X posts and leaves out adverts", () => {
    document.body.innerHTML = `
      <article data-testid="tweet">
        <div data-testid="User-Name"><a href="/ada">Ada</a><a href="/ada">@ada</a>
          <a href="https://x.com/ada/status/1234567890123"><time datetime="x">1h</time></a></div>
        <div data-testid="tweetText">Hello <span>world</span></div>
        <div data-testid="tweetPhoto"><img src="https://pbs.twimg.com/a.jpg"></div>
      </article>
      <article data-testid="tweet"><div data-testid="tweetText">Buy</div></article>`;
    expect(collectXPosts()).toEqual({
      signedOut: false,
      posts: [
        {
          url: "https://x.com/ada/status/1234567890123",
          author: "Ada @ada",
          text: "Hello world",
          image: "https://pbs.twimg.com/a.jpg"
        }
      ]
    });
  });

  it("reads Xiaohongshu notes with the link that opens", () => {
    const note = "https://www.xiaohongshu.com/explore/6766a1b2000000000c03d4e5";
    document.body.innerHTML = `
      <section class="note-item">
        <a href="${note}" style="display:none"></a>
        <a class="cover" href="${note}?xsec_token=T"><img src="https://c.example/a.webp"></a>
        <div class="footer"><a class="title"><span>手冲咖啡</span></a>
          <div class="author-wrapper"><a class="author" href="/user/profile/1"><span class="name">小林</span></a></div></div>
      </section>
      <section>Not a note</section>`;
    expect(collectXiaohongshuPosts()).toEqual({
      signedOut: false,
      posts: [
        {
          url: `${note}?xsec_token=T`,
          author: "小林",
          text: "手冲咖啡",
          image: "https://c.example/a.webp"
        }
      ]
    });
    document.body.innerHTML = `<div class="login-container"></div>`;
    expect(collectXiaohongshuPosts()).toEqual({ signedOut: true, posts: [] });
  });
});
