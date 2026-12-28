import type { LinkPreview } from "@runlet/shared";

import { readText } from "./public-fetch";

/** A page's head is near its start; the rest is never read. */
const MAX_HTML_BYTES = 256_000;

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 300;

/** The few entities titles and descriptions actually use. */
export function decodeEntities(text: string) {
  const named: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: " "
  };
  return text.replace(
    /&(#x[\da-f]+|#\d+|[a-z]+);/gi,
    (entity, body: string) => {
      if (body.startsWith("#")) {
        const hex = body[1] === "x" || body[1] === "X";
        const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
        return code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : entity;
      }
      return named[body.toLowerCase()] ?? entity;
    }
  );
}

function clean(text: string | undefined, max: number) {
  const value = decodeEntities(text ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!value) return undefined;
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/** An https URL for a picture the page names, relative to the page. */
function httpsUrl(href: string | undefined, base: URL) {
  if (!href) return undefined;
  try {
    const url = new URL(decodeEntities(href.trim()), base);
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The preview of a fetched page, from its Open Graph and Twitter tags,
 * falling back to <title> and the description meta; null when the page
 * offers nothing beyond its address.
 */
export async function pageMeta(
  response: Response,
  base: URL
): Promise<LinkPreview | null> {
  const link = base.href;
  const type = response.headers.get("Content-Type") ?? "";
  if (type.startsWith("image/")) {
    void response.body?.cancel();
    const name = base.pathname.split("/").pop() || base.hostname;
    return { url: link, title: decodeURIComponent(name), image: base.href };
  }
  if (!type.includes("html")) {
    void response.body?.cancel();
    return null;
  }
  const meta = new Map<string, string>();
  let title = "";
  let icon: string | undefined;
  const html = await readText(response, MAX_HTML_BYTES);
  await new HTMLRewriter()
    .on("meta", {
      element(el) {
        const key = (
          el.getAttribute("property") ??
          el.getAttribute("name") ??
          ""
        ).toLowerCase();
        const content = el.getAttribute("content");
        if (key && content && !meta.has(key)) meta.set(key, content);
      }
    })
    .on("title", {
      text(chunk) {
        title += chunk.text;
      }
    })
    .on("link[rel][href]", {
      element(el) {
        const rel = el.getAttribute("rel")?.toLowerCase() ?? "";
        if (!icon && /(^|\s)(icon|apple-touch-icon)(\s|$)/.test(rel)) {
          icon = el.getAttribute("href") ?? undefined;
        }
      }
    })
    .transform(new Response(html))
    .text();

  const pick = (...keys: string[]) =>
    keys.map((k) => meta.get(k)).find((v) => v?.trim());
  const description = clean(
    pick("og:description", "twitter:description", "description"),
    MAX_DESCRIPTION
  );
  const image = httpsUrl(
    pick(
      "og:image:secure_url",
      "og:image",
      "twitter:image",
      "twitter:image:src"
    ),
    base
  );
  const heading = clean(pick("og:title", "twitter:title") ?? title, MAX_TITLE);
  if (!heading && !description && !image) return null;
  return {
    url: link,
    title: heading ?? base.hostname,
    description,
    image,
    siteName: clean(pick("og:site_name", "application-name"), MAX_TITLE),
    icon: httpsUrl(icon ?? "/favicon.ico", base)
  };
}
