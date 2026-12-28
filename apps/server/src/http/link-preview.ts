import type { LinkPreview } from "@runlet/shared";

import { log } from "../log/logger";
import { pageMeta } from "./page-meta";
import { fetchPublic, isPublicUrl } from "./public-fetch";

/** A slow site must not hold the chat's cards for long. */
const TIMEOUT_MS = 6_000;
/** How long a page's preview is reused, by the Worker and the client. */
const MAX_AGE = 86_400;

/** Some sites only serve their tags to crawlers that say who they are. */
const HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; RunletLinkPreview/1.0; +https://github.com/onpiste/let)",
  Accept: "text/html,application/xhtml+xml,image/*;q=0.8,*/*;q=0.5"
};

type Cached = { preview: LinkPreview | null };

async function lookup(link: string): Promise<LinkPreview | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const page = await fetchPublic(new URL(link), { headers: HEADERS, signal });
  if (!page?.response.ok) {
    void page?.response.body?.cancel();
    return null;
  }
  // Card links open what the user shared, not where it redirected.
  const preview = await pageMeta(page.response, page.url);
  return preview && { ...preview, url: link };
}

function respond(preview: LinkPreview | null) {
  const headers = { "Cache-Control": `private, max-age=${MAX_AGE}` };
  return preview
    ? Response.json(preview, { headers })
    : new Response(null, { status: 204, headers });
}

/**
 * `GET LINK_PREVIEW_ROUTE?url=…` (signed in): the title, description and
 * picture of a page linked in a chat, or 204 when there is nothing to show.
 * Results are kept in the colo's cache for a day, so a link shown in many
 * messages is fetched once.
 */
export async function handleLinkPreview(request: Request) {
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }
  const link = new URL(request.url).searchParams.get("url") ?? "";
  let target: URL;
  try {
    target = new URL(link);
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (!isPublicUrl(target)) return new Response("Bad url", { status: 400 });

  const key = new Request(
    `https://link-preview.runlet.invalid/?url=${encodeURIComponent(target.href)}`
  );
  const cache = caches.default;
  const hit = await cache.match(key);
  // Trust boundary: only this handler writes these entries.
  if (hit) return respond((await hit.json<Cached>()).preview);

  let preview: LinkPreview | null = null;
  try {
    preview = await lookup(target.href);
  } catch (error) {
    // Sites time out and refuse bots all the time; the card just isn't shown.
    log.warn("link-preview", "Preview fetch failed", {
      host: target.hostname,
      problem: String(error)
    });
    // Not cached: the next look may find the site up again.
    return respond(null);
  }
  const body: Cached = { preview };
  await cache.put(
    key,
    Response.json(body, {
      headers: { "Cache-Control": `max-age=${MAX_AGE}` }
    })
  );
  return respond(preview);
}
