import {
  BROWSER_LINK_OPS,
  FEED_SITES,
  type BrowserLinkOp,
  type FeedSite,
  type ReadPostsParams
} from "@cot/shared";

import { isPublicUrl } from "../http/public-fetch";
import type { Candidate } from "./find";

const DAY_MS = 24 * 60 * 60 * 1000;
const TITLE_LIMIT = 120;
const TEXT_LIMIT = 1000;
const AUTHOR_LIMIT = 80;
const MAX_POSTS = 15;

/** The user's BrowserLink, as far as the feed needs it. */
export type FeedBrowser = {
  status(): Promise<{ connected: boolean }>;
  call(
    operation: BrowserLinkOp,
    params: Record<string, unknown>
  ): Promise<unknown>;
};

type Post = { url: string; time: number };

/** Posts on these sites, by link. Their ids carry the time they were made. */
const SITES: Record<
  FeedSite,
  { maxAgeMs: number; post: (url: URL) => Post | null }
> = {
  x: {
    maxAgeMs: 8 * DAY_MS,
    post: ({ hostname, pathname }) => {
      if (!/^(?:www\.)?(?:x|twitter)\.com$/.test(hostname)) return null;
      const match = /^\/(\w{1,20})\/status\/(\d{10,20})/.exec(pathname);
      if (!match?.[1] || !match[2]) return null;
      return {
        url: `https://x.com/${match[1]}/status/${match[2]}`,
        time: Number(BigInt(match[2]) >> 22n) + 1_288_834_974_657
      };
    }
  },
  xiaohongshu: {
    // Its home page and search show few notes from this week: a shorter time
    // would leave next to nothing.
    maxAgeMs: 90 * DAY_MS,
    post: ({ hostname, pathname, searchParams }) => {
      if (!/^www\.(?:xiaohongshu|rednote)\.com$/.test(hostname)) return null;
      const match =
        /^\/(explore|search_result|discovery\/item)\/([\da-f]{24})$/.exec(
          pathname
        );
      if (!match?.[2]) return null;
      const id = match[2];
      // rednote.com, where it sends people abroad, has links without tokens.
      const page = match[1] === "discovery/item" ? match[1] : "explore";
      // Without its token a note doesn't open in a browser.
      const token = searchParams.get("xsec_token");
      const query = token
        ? `?${new URLSearchParams({ xsec_token: token, xsec_source: "pc_feed" }).toString()}`
        : "";
      return {
        url: `${NOTE_SITE}${page}/${id}${query}`,
        time: Number.parseInt(id.slice(0, 8), 16) * 1000
      };
    }
  }
};

const NOTE_SITE = "https://www.xiaohongshu.com/";

/**
 * A story's link without what changes each time it is found: a note's token.
 */
export function stableUrl(url: string) {
  return url.startsWith(NOTE_SITE) ? (url.split("?")[0] ?? url) : url;
}

function text(value: unknown, max: number) {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim().slice(0, max)
    : "";
}

function parse(value: unknown) {
  return typeof value === "string" && URL.canParse(value)
    ? new URL(value)
    : null;
}

/**
 * What the extension sent, as candidates. It comes from pages other people
 * write on, so only links to a post on the site itself are kept.
 */
export function postStories(
  site: FeedSite,
  posts: unknown,
  now: number
): Candidate[] {
  const { maxAgeMs, post } = SITES[site];
  const stories: Candidate[] = [];
  for (const entry of Array.isArray(posts) ? (posts as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    // Untrusted shape: each field is checked as it is read.
    const fields = entry as Record<string, unknown>;
    const link = parse(fields.url);
    const found = link && post(link);
    const summary = text(fields.text, TEXT_LIMIT);
    if (!found || !summary || now - found.time > maxAgeMs) continue;
    const author = text(fields.author, AUTHOR_LIMIT);
    const image = parse(fields.image);
    stories.push({
      title: summary.slice(0, TITLE_LIMIT),
      summary,
      url: found.url,
      source: author ? `${FEED_SITES[site]} · ${author}` : FEED_SITES[site],
      image:
        image?.protocol === "https:" && isPublicUrl(image) ? image.href : null,
      publishedAt: new Date(found.time).toISOString()
    });
  }
  return stories.slice(0, MAX_POSTS);
}

/** Posts of the accounts the user follows, or about `query`. */
export async function readPosts(
  browser: FeedBrowser,
  site: FeedSite,
  query: string | null
) {
  const params: ReadPostsParams = { site, query };
  const posts = await browser.call(BROWSER_LINK_OPS.readPosts, params);
  return postStories(site, posts, Date.now());
}
