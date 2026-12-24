import type { FeedSite, ReadPostsParams, SitePost } from "@cot/shared";

/** What a page showed; `signedOut` when it asked to sign in instead. */
export type PagePosts = { posts: SitePost[]; signedOut: boolean };

/** X searches this far back; the server drops anything older anyway. */
const X_DAYS = 7;

/** The page that shows the posts asked for. */
export function postsUrl({ site, query }: ReadPostsParams, now: number) {
  if (site === "x") {
    const since = new Date(now - X_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10);
    // The latest from the accounts they follow, or the top posts on a topic.
    const search: Record<string, string> = query
      ? { q: `${query} since:${since} -filter:replies` }
      : { q: "filter:follows -filter:replies", f: "live" };
    return `https://x.com/search?${new URLSearchParams(search).toString()}`;
  }
  return query
    ? `https://www.xiaohongshu.com/search_result?${new URLSearchParams({ keyword: query, source: "web_explore_feed" }).toString()}`
    : "https://www.xiaohongshu.com/explore";
}

/**
 * These two run inside the page (chrome.scripting serializes them), so they
 * can't use anything from outside their own body. They only read, and lean
 * on links and test ids, which change less than class names.
 */
export function collectXPosts(): PagePosts {
  const posts: SitePost[] = [];
  for (const tweet of document.querySelectorAll('[data-testid="tweet"]')) {
    // Only real posts have a time that links to them; adverts don't.
    const link = tweet.querySelector("time")?.closest("a")?.href;
    const text = tweet.querySelector('[data-testid="tweetText"]')?.textContent;
    if (!link || !text?.trim()) continue;
    const handle = new URL(link).pathname.split("/")[1] ?? "";
    const name = tweet.querySelector(
      '[data-testid="User-Name"] a'
    )?.textContent;
    const image = tweet.querySelector<HTMLImageElement>(
      '[data-testid="tweetPhoto"] img'
    );
    posts.push({
      url: link,
      author: `${name ?? ""} @${handle}`.trim(),
      text,
      image: image?.src ?? null
    });
  }
  const signedOut =
    /^\/(?:login|i\/flow\/|account\/access)/.test(location.pathname) ||
    document.querySelector('[data-testid="loginButton"]') !== null;
  return { posts, signedOut };
}

export function collectXiaohongshuPosts(): PagePosts {
  const posts: SitePost[] = [];
  for (const card of document.querySelectorAll("section")) {
    const links = [
      ...card.querySelectorAll<HTMLAnchorElement>(
        'a[href*="/explore/"], a[href*="/search_result/"], a[href*="/discovery/item/"]'
      )
    ];
    // Cards repeat the link without the token a note needs to open.
    const link = links.find((a) => a.href.includes("xsec_token=")) ?? links[0];
    const text = card.querySelector(".title")?.textContent;
    if (!link || !text?.trim()) continue;
    const author = card.querySelector(
      '.author .name, a[href*="/user/profile/"] .name, a[href*="/user/profile/"]'
    );
    posts.push({
      url: link.href,
      author: author?.textContent?.trim() ?? "",
      text,
      // A plain picture: the author's small one sits in their own link.
      image:
        card.querySelector<HTMLImageElement>('a:not([href*="/user/"]) img')
          ?.src ?? null
    });
  }
  const signedOut =
    /\/(?:website-)?login/.test(location.pathname) ||
    document.querySelector(".login-container") !== null;
  return { posts, signedOut };
}

export const COLLECTORS: Record<FeedSite, () => PagePosts> = {
  x: collectXPosts,
  xiaohongshu: collectXiaohongshuPosts
};
