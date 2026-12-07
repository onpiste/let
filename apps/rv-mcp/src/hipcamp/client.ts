/**
 * Calls Hipcamp's web GraphQL API the way its own web app does: a persisted
 * query (only the hash is sent, never the query text) plus the web app's
 * platform headers. No user sign-in is involved.
 */

const BASE = "https://www.hipcamp.com";

export type HipcampConfig = {
  apiKey: string;
  searchHash: string;
  sitesHash: string;
};

type GraphQLResponse<T> = {
  data?: T | null;
  errors?: { message: string }[];
};

export class HipcampError extends Error {
  override name = "HipcampError";
}

export async function persistedQuery<T>(
  config: HipcampConfig,
  path: "/graphql/search" | "/graphql/camper",
  hash: string,
  variables: Record<string, unknown>
): Promise<T> {
  const response = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "hipcamp-platform": "Web",
      "hipcamp-api-key": config.apiKey
    },
    body: JSON.stringify({
      variables,
      extensions: { persistedQuery: { version: 1, sha256Hash: hash } }
    })
  });
  if (!response.ok) {
    throw new HipcampError(
      `Hipcamp answered HTTP ${response.status}. ` +
        (response.status === 404
          ? "The API key is missing or no longer accepted."
          : "Try again shortly.")
    );
  }
  // Trust boundary: the shape is Hipcamp's, checked by the callers' mappers.
  const body = (await response.json()) as GraphQLResponse<T>;
  const first = body.errors?.[0];
  if (first) {
    throw new HipcampError(
      first.message.includes("PersistedQueryNotFound")
        ? "Hipcamp changed its web app; the query hashes in wrangler.jsonc need updating."
        : `Hipcamp rejected the query: ${first.message}`
    );
  }
  if (!body.data) throw new HipcampError("Hipcamp returned no data.");
  return body.data;
}

/** A link a person can open to book; `dates` carries the stay into the page. */
export function landUrl(
  path: string,
  stay: { arrive?: string; depart?: string; adults?: number }
): string {
  const url = new URL(path, BASE);
  if (stay.arrive && stay.depart) {
    url.searchParams.set("arrive", stay.arrive);
    url.searchParams.set("depart", stay.depart);
  }
  if (stay.adults) url.searchParams.set("adults", String(stay.adults));
  return url.toString();
}

const PHOTO_HOST = "https://img.hipcamp.com/";
const RESIZED = `${PHOTO_HOST}image/upload/c_limit,f_auto,q_60,w_800/`;

/**
 * Most photo filenames are Cloudinary ids ("v123/land-photos/x.jpg") that
 * take a resize; older ones ("images/v123/...") are full paths on the host.
 */
export function photoUrl(filename: string | null | undefined) {
  if (!filename) return undefined;
  return filename.startsWith("images/")
    ? PHOTO_HOST + filename
    : RESIZED + filename;
}
