const FRAMING_HEADERS = [
  "content-length",
  "content-encoding",
  "transfer-encoding",
  "connection"
] as const;

export function createStreamingResponseHeaders(
  upstreamHeaders: Headers
): Headers {
  const headers = new Headers(upstreamHeaders);

  for (const header of FRAMING_HEADERS) {
    headers.delete(header);
  }

  headers.set("content-type", "text/event-stream; charset=utf-8");
  headers.set("cache-control", "no-cache, no-transform");
  headers.set("x-accel-buffering", "no");

  return headers;
}
