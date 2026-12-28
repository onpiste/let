/**
 * Web search through Keenable (https://docs.keenable.ai). It works without a
 * key, so every deployment can search; keyless calls share an hourly limit
 * per IP address, so set KEENABLE_API_KEY for anything but a first look.
 */

/** Optional secret; `wrangler types` only lists required ones. */
type KeenableSecrets = { KEENABLE_API_KEY?: string };

type SearchResponse = {
  results?: {
    title?: string;
    url?: string;
    snippet?: string;
    published_at?: string;
  }[];
};

const MAX_RESULTS = 8;
/** Enough of each page to answer from, without flooding the context. */
const SNIPPET_CHARS = 1000;
const TIMEOUT_MS = 15_000;

/** KEENABLE_API_URL set to "" turns Keenable off. */
export function keenableEnabled(env: Env) {
  return Boolean(env.KEENABLE_API_URL);
}

/**
 * The pages that match `query`, as numbered excerpts for the model to answer
 * from and cite; null when there are none.
 */
export async function keenableSearch(env: Env, query: string) {
  const { KEENABLE_API_KEY } = env as Env & KeenableSecrets;
  const base = env.KEENABLE_API_URL.replace(/\/$/, "");
  const response = await fetch(
    `${base}/v1/search${KEENABLE_API_KEY ? "" : "/public"}`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        // Keyless calls must name the app instead.
        ...(KEENABLE_API_KEY
          ? { "x-api-key": KEENABLE_API_KEY }
          : { "x-keenable-title": "Runlet" })
      },
      body: JSON.stringify({
        query,
        max_results: MAX_RESULTS,
        snippet_max_length: SNIPPET_CHARS
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    }
  );
  if (!response.ok) {
    const detail = (await response.text()).slice(0, 300);
    throw new Error(`Keenable API ${response.status}: ${detail}`);
  }
  // Trust boundary: the shape is Keenable's documented response.
  const { results = [] } = (await response.json()) as SearchResponse;
  const pages = results.flatMap(({ title, url, snippet, published_at }) =>
    url
      ? [
          {
            heading: `${title ?? url} — ${url}`,
            published: published_at?.slice(0, 10),
            snippet
          }
        ]
      : []
  );
  if (!pages.length) return null;
  return pages
    .map(({ heading, published, snippet }, i) =>
      [
        `[${i + 1}] ${heading}`,
        ...(published ? [`Published: ${published}`] : []),
        ...(snippet ? [snippet] : [])
      ].join("\n")
    )
    .join("\n\n");
}
