import { decodeEntities } from "../http/page-meta";
import { fetchPublic, isPublicUrl, readText } from "../http/public-fetch";
import type { Candidate } from "./find";

const TIMEOUT_MS = 10_000;
/** Feeds with whole articles in them get long; the newest come first. */
const MAX_BYTES = 1_000_000;
/** What a search returns first is the most relevant. */
const MAX_STORIES = 8;
const DAY_MS = 24 * 60 * 60 * 1000;
/** News searches slip older pieces in. */
const SEARCH_AGE_MS = 8 * DAY_MS;
/** Many blogs post now and then, and a new subscriber wants to see it. */
const SUBSCRIBED_AGE_MS = 30 * DAY_MS;

const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; RunletFeed/1.0; +https://github.com/onpiste/let)",
  Accept:
    "application/rss+xml,application/atom+xml,application/xml;q=0.9,text/html;q=0.8,*/*;q=0.5"
};

/** What `tag` holds, with CDATA and one level of entities undone. */
function raw(xml: string, tag: string) {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i");
  const text = match.exec(xml)?.[1] ?? "";
  const cdata = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(text)?.[1];
  // Outside CDATA, HTML in a description is escaped once more.
  return cdata ?? decodeEntities(text);
}

/** HTML as text; its own entities are a level below the document's. */
function plain(html: string) {
  return decodeEntities(html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function field(xml: string, ...tags: string[]) {
  for (const tag of tags) {
    const text = plain(raw(xml, tag));
    if (text) return text;
  }
  return "";
}

function publicUrl(text: string, base?: URL) {
  try {
    const url = new URL(text, base);
    return isPublicUrl(url) ? url : null;
  } catch {
    return null;
  }
}

function attribute(tag: string, name: string) {
  const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i");
  const found = match.exec(tag);
  return decodeEntities(found?.[1] ?? found?.[2] ?? "").trim();
}

/** The article: RSS has the link as text, Atom as an attribute. */
function articleUrl(item: string, base?: URL) {
  const links = [...item.matchAll(/<link\s[^>]*>/gi)].map(([tag]) => tag);
  const alternate =
    links.find((tag) => attribute(tag, "rel") === "alternate") ??
    links.find((tag) => !attribute(tag, "rel"));
  const link =
    field(item, "link") || (alternate ? attribute(alternate, "href") : "");
  const url = link ? publicUrl(link, base) : null;
  // Bing sends its links through a click counter.
  const target = url?.hostname.endsWith("bing.com")
    ? url.searchParams.get("url")
    : null;
  return (target ? publicUrl(target) : null) ?? url;
}

/** The picture an item names, or the first one in its text. */
function pictureUrl(item: string, html: string, base?: URL) {
  const named =
    /<media:(?:thumbnail|content)\s[^>]*>/i.exec(item)?.[0] ??
    /<enclosure\s[^>]*type=["']image[^>]*>/i.exec(item)?.[0] ??
    "";
  const link =
    field(item, "News:Image") ||
    (/type=["'](?:video|audio)/i.test(named) ? "" : attribute(named, "url")) ||
    attribute(/<img\s[^>]*>/i.exec(html)?.[0] ?? "", "src");
  const url = link ? publicUrl(link, base) : null;
  if (url) url.protocol = "https:";
  return url?.href ?? null;
}

/** Everything before the first story, and each story, cut without backtracking. */
function sections(xml: string) {
  const [head = "", ...items] = xml.split(/<(?:item|entry)(?=[\s>])/i);
  return {
    head,
    items: items.map((item) => item.split(/<\/(?:item|entry)>/i)[0] ?? "")
  };
}

/** Whether this is an RSS or Atom document rather than, say, a web page. */
function isRss(text: string) {
  // The first element decides: pages carry RDF and the like further in.
  const first = /<([a-z][\w:]*)[\s>]/i.exec(
    text.slice(0, 20_000).replace(/<!--[\s\S]*?-->/g, "")
  );
  return /^(?:rss|feed|rdf:RDF)$/i.test(first?.[1] ?? "");
}

/**
 * The stories of an RSS or Atom document that are recent and have a usable
 * link. `base` is where it came from, for relative links.
 */
export function parseRss(xml: string, now: number, base?: URL): Candidate[] {
  const { head, items } = sections(xml);
  // A news search's own title ("AI - BingNews") is nobody's source.
  const channel = base ? field(head, "title") : "";
  const maxAge = base ? SUBSCRIBED_AGE_MS : SEARCH_AGE_MS;
  const stories: Candidate[] = [];
  for (const item of items) {
    if (stories.length === MAX_STORIES) break;
    const url = articleUrl(item, base);
    const title = field(item, "title");
    if (!url || !title) continue;
    const time = Date.parse(
      field(item, "pubDate", "published", "updated", "dc:date")
    );
    if (now - time > maxAge) continue;
    const html =
      raw(item, "description") ||
      raw(item, "summary") ||
      raw(item, "content:encoded") ||
      raw(item, "content");
    stories.push({
      title,
      summary: plain(html),
      url: url.href,
      source:
        field(item, "News:Source") ||
        (base ? channel : field(item, "source")) ||
        url.hostname.replace(/^www\./, ""),
      image: pictureUrl(item, html, base),
      publishedAt: Number.isNaN(time) ? null : new Date(time).toISOString()
    });
  }
  return stories;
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

async function load(address: string) {
  const page = await fetchPublic(new URL(address), {
    headers: HEADERS,
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  if (!page) throw new Error("not a public address");
  if (!page.response.ok) {
    void page.response.body?.cancel();
    throw new Error(`the site answered ${page.response.status}`);
  }
  return { text: await readText(page.response, MAX_BYTES), url: page.url };
}

/** The recent stories of a feed the user subscribed to. */
export async function readRss(address: string) {
  const { text, url } = await load(address);
  if (!isRss(text)) throw new Error("no RSS there any more");
  return parseRss(text, Date.now(), url);
}

/**
 * The feed at an address the user typed: the address itself, or the one a
 * web page names in its head, so that a site's front page will do.
 */
export async function findRss(address: string): Promise<string> {
  const { text, url } = await load(address);
  if (isRss(text)) return new URL(address).href;
  for (const [tag] of text.matchAll(/<link\s[^>]*>/gi)) {
    if (!/application\/(?:rss|atom)\+xml/i.test(attribute(tag, "type"))) {
      continue;
    }
    const link = publicUrl(attribute(tag, "href"), url);
    if (link) return link.href;
  }
  throw new Error("no RSS or Atom feed there");
}
