/**
 * Turns a place name into coordinates. Hipcamp's search API does not geocode
 * on the server (a bare `q` falls back to the middle of the US), so the
 * client must. Both services below need no key. Nominatim reads free text
 * ("Big Sur, CA") but rate-limits shared IPs; Open-Meteo matches only place
 * names, so it is the fallback, fed the part before the first comma.
 */

export type Place = { latitude: number; longitude: number; label: string };

type NominatimHit = { lat: string; lon: string; display_name: string };
type OpenMeteoHit = {
  latitude: number;
  longitude: number;
  name: string;
  admin1?: string;
  country?: string;
};

const USER_AGENT = "rv-mcp/0.1 (campsite search MCP server)";

async function nominatim(query: string): Promise<Place | undefined> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: { "user-agent": USER_AGENT },
    // Place names don't move; let Cloudflare's cache absorb repeats.
    cf: { cacheTtl: 86_400, cacheEverything: true }
  });
  if (!response.ok) throw new Error(`Nominatim HTTP ${response.status}`);
  // Trust boundary: Nominatim's documented JSON shape.
  const hit = ((await response.json()) as NominatimHit[])[0];
  return hit
    ? {
        latitude: Number(hit.lat),
        longitude: Number(hit.lon),
        label: hit.display_name
      }
    : undefined;
}

async function openMeteo(query: string): Promise<Place | undefined> {
  const name = query.split(",")[0]?.trim() ?? query;
  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", name);
  url.searchParams.set("count", "1");
  const response = await fetch(url, {
    cf: { cacheTtl: 86_400, cacheEverything: true }
  });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  // Trust boundary: Open-Meteo's documented JSON shape.
  const body = (await response.json()) as { results?: OpenMeteoHit[] };
  const hit = body.results?.[0];
  if (!hit) return undefined;
  const label = [hit.name, hit.admin1, hit.country].filter(Boolean).join(", ");
  return { latitude: hit.latitude, longitude: hit.longitude, label };
}

export async function geocode(query: string): Promise<Place | undefined> {
  try {
    return await nominatim(query);
  } catch {
    // Rate-limited or down: a name-only lookup beats failing the search.
    return openMeteo(query);
  }
}
