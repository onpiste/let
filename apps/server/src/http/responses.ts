/** Headers that keep auth and API responses out of every cache. */
export function noStore(init?: HeadersInit) {
  const headers = new Headers(init);
  headers.set("Cache-Control", "no-store");
  return headers;
}

export function jsonResponse(body: unknown, init?: ResponseInit) {
  return Response.json(body, { ...init, headers: noStore(init?.headers) });
}

/** Private text the browser saves as `fileName` rather than showing. */
export function downloadResponse(text: string, fileName: string, type: string) {
  return new Response(text, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store"
    }
  });
}
