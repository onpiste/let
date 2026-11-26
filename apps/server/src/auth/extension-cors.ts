/**
 * CORS for the extension's HTTP calls. A WebExtension has a
 * `chrome-extension://` or `moz-extension://` origin; echoing it is safe
 * because every request still needs a valid bearer or one-time ticket.
 */
export function extensionCors(request: Request) {
  const headers = new Headers();
  const origin = request.headers.get("Origin") ?? "";
  if (
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("moz-extension://")
  ) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    headers.set("Access-Control-Max-Age", "600");
  }
  return headers;
}
