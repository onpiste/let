import { decodeEntities, isPublicUrl } from "../http/page-meta";
import type { Candidate } from "./find";

const TIMEOUT_MS = 10_000;
/** What a search returns first is the most relevant. */
const MAX_STORIES = 8;
/** News searches slip older pieces in. */
const MAX_AGE_MS = 8 * 24 * 60 * 60 * 1000;

/** The text of an item's `tag`, without CDATA, entities or markup. */
function field(item: string, tag: string) {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const raw = match.exec(item)?.[1] ?? "";
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(raw)?.[1];
  // Outside CDATA, HTML in a description is escaped once more.
  return (cdata ?? decodeEntities(raw))
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function publicUrl(text: string) {
  try {
    const url = new URL(text);
    return isPublicUrl(url) ? url : null;
  } catch {
    return null;
  }
}

/** The article itself when the link goes through a click counter (Bing). */
function articleUrl(link: string) {
  const url = publicUrl(link);
  const target = url?.searchParams.get("url");
  return (target ? publicUrl(target) : null) ?? url;
}

/** The stories of an RSS document that are recent and have a usable link. */
export function parseRss(xml: string, now: number): Candidate[] {
  const stories: Candidate[] = [];
  for (const [item] of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const url = articleUrl(field(item, "link"));
    const title = field(item, "title");
    if (!url || !title) continue;
    const time = Date.parse(field(item, "pubDate"));
    if (now - time > MAX_AGE_MS) continue;
    const image = publicUrl(field(item, "News:Image"));
    if (image) image.protocol = "https:";
    stories.push({
      title,
      summary: field(item, "description"),
      url: url.href,
      source:
        field(item, "News:Source") ||
        field(item, "source") ||
        url.hostname.replace(/^www\./, ""),
      image: image?.href ?? null,
      publishedAt: Number.isNaN(time) ? null : new Date(time).toISOString()
    });
  }
  return stories.slice(0, MAX_STORIES);
}

/** Searches the deployment's news feed (`FEED_NEWS_URL`); needs no key. */
export async function searchRss(template: string, topic: string) {
  const url = template.replace("{query}", encodeURIComponent(topic));
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!response.ok) throw new Error(`News search ${response.status}`);
  return parseRss(await response.text(), Date.now());
}
