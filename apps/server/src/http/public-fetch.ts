const MAX_REDIRECTS = 4;

/**
 * Whether the Worker may fetch this URL for someone: http(s) on a public
 * hostname. Workers can't reach private networks in production, but
 * `bun run dev` can, so literal IPs and local names are refused here too.
 */
export function isPublicUrl(url: URL) {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.startsWith("[")) return false;
  if (/\.(local|localhost|internal|lan|home|arpa)$/.test(host)) return false;
  // Any IPv4 literal: a shared link names a site, not an address.
  return !/^\d+\.\d+\.\d+\.\d+$/.test(host);
}

/**
 * Fetches a page someone gave the address of, following redirects by hand so
 * every hop is checked like the first. Null when one isn't a public URL or
 * there are too many; `url` is where it ended up.
 */
export async function fetchPublic(
  start: URL,
  init: Pick<RequestInit, "headers" | "signal">
) {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicUrl(url)) return null;
    // oxlint-disable-next-line no-await-in-loop -- each hop needs the last
    const response = await fetch(url, { ...init, redirect: "manual" });
    const next = response.headers.get("Location");
    if (response.status < 300 || response.status >= 400 || !next) {
      return { response, url };
    }
    void response.body?.cancel();
    url = new URL(next, url);
  }
  return null;
}

/** The start of a response as text, at most `maxBytes` of it. */
export async function readText(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < maxBytes) {
    // oxlint-disable-next-line no-await-in-loop -- a stream reads in order
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  void reader.cancel().catch(() => undefined);
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  const type = response.headers.get("Content-Type") ?? "";
  const start = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
  const charset =
    /charset=["']?([\w-]+)/i.exec(type)?.[1] ??
    /^\s*<\?xml[^>]*encoding=["']([\w-]+)/i.exec(start)?.[1] ??
    "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
