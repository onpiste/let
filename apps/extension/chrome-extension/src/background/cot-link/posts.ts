import { isFeedSite, type ReadPostsParams, type SitePost } from "@cot/shared";

import { isUrlAllowed } from "../browser/util";
import { filterExternalContent } from "../services/guardrails";
import { COLLECTORS, type PagePosts, postsUrl } from "./post-pages";

/** The server drops the old ones; more would load the site for nothing. */
const MAX_POSTS = 24;
const LOOK_EVERY_MS = 1000;
/** Well inside the time the server waits for an answer. */
const MAX_LOOKS = 25;
/** Looks that find nothing new before it settles for what there is. */
const IDLE_LOOKS = 4;

type Firewall = { allowedUrls: string[]; deniedUrls: string[] };

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/** Null while the tab is still loading or moving on to another page. */
async function look(
  tabId: number,
  collect: () => PagePosts
): Promise<PagePosts | null> {
  try {
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId },
      func: collect
    });
    return frame?.result ?? null;
  } catch {
    // Throws for a closed tab too, which ends the wait below.
    await chrome.tabs.get(tabId);
    return null;
  }
}

async function scrollDown(tabId: number) {
  await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      window.scrollBy(0, window.innerHeight);
      // Chrome holds back a hidden tab's own scroll events.
      window.dispatchEvent(new Event("scroll"));
    }
  });
}

/** Looks at the page as it fills, until it has enough or stops growing. */
async function collectPosts(tabId: number, params: ReadPostsParams) {
  const found = new Map<string, SitePost>();
  let signedOut = false;
  let idle = 0;
  for (let i = 0; i < MAX_LOOKS && found.size < MAX_POSTS; i++) {
    // oxlint-disable-next-line no-await-in-loop -- waiting for the page
    await wait(LOOK_EVERY_MS);
    // oxlint-disable-next-line no-await-in-loop -- waiting for the page
    const page = await look(tabId, COLLECTORS[params.site]);
    if (!page) continue;
    signedOut = page.signedOut;
    const before = found.size;
    for (const post of page.posts) found.set(post.url, post);
    idle = found.size > before ? 0 : idle + 1;
    if (idle >= IDLE_LOOKS && (found.size > 0 || signedOut)) break;
    // oxlint-disable-next-line no-await-in-loop -- waiting for the page
    if (found.size > before) await scrollDown(tabId);
  }
  // A search may find nothing; the home page always has something.
  if (found.size === 0 && (signedOut || params.query === null)) {
    throw new Error("showed no posts; check in Chrome that you're signed in");
  }
  return [...found.values()].slice(0, MAX_POSTS);
}

function readParams({ site, query }: Record<string, unknown>): ReadPostsParams {
  if (!isFeedSite(site)) throw new Error("unknown site");
  return { site, query: typeof query === "string" && query ? query : null };
}

/**
 * The posts a site shows this user, for Cot's feed: opened in a background
 * tab with their own sign-in, read, and closed. It never clicks, types or
 * takes over the tab they are in.
 */
export async function readPosts(
  input: Record<string, unknown>,
  { allowedUrls, deniedUrls }: Firewall
): Promise<SitePost[]> {
  const params = readParams(input);
  const url = postsUrl(params, Date.now());
  if (!isUrlAllowed(url, allowedUrls, deniedUrls)) {
    throw new Error("blocked by the extension's site firewall");
  }
  const tab = await chrome.tabs.create({ url, active: false });
  if (tab.id === undefined) throw new Error("couldn't open a tab");
  const tabId = tab.id;
  try {
    await chrome.tabs.update(tabId, { muted: true });
    const posts = await collectPosts(tabId, params);
    // Strangers wrote these, and they go to the model that picks stories.
    return posts.map(({ url: link, image, author, text }) => ({
      url: link,
      image,
      author: filterExternalContent(author, false),
      text: filterExternalContent(text, false)
    }));
  } finally {
    // Already gone when the user closed it.
    await chrome.tabs.remove(tabId).catch(() => undefined);
  }
}
