/** Where Vite puts the web app's build; every file name carries a hash. */
export const BUILT_ASSETS_PATH = "/assets/";

/**
 * The web app's scripts and styles, kept by the browser for good: a change
 * gets a new name, so opening the app never re-checks them. A name that is
 * gone (an old tab, or a deploy still spreading) must be a 404: the static
 * assets answer it with the app's HTML page, which would be cached as the
 * script.
 */
export async function handleBuiltAsset(request: Request, env: Env) {
  const asset = await env.ASSETS.fetch(request);
  if (asset.headers.get("Content-Type")?.includes("text/html")) {
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" }
    });
  }
  if (!asset.ok && asset.status !== 304) return asset;
  const response = new Response(asset.body, asset);
  response.headers.set("Cache-Control", "public, max-age=31536000, immutable");
  return response;
}
