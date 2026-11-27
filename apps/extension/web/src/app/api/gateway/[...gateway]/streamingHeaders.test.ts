import assert from "node:assert/strict";
import test from "node:test";

import { createStreamingResponseHeaders } from "./streamingHeaders";

test("createStreamingResponseHeaders removes upstream framing headers after stream transformation", () => {
  const upstreamHeaders = new Headers({
    "content-type": "application/x-ndjson",
    "content-length": "1234",
    "content-encoding": "gzip",
    "transfer-encoding": "chunked",
    connection: "keep-alive",
    vary: "Accept-Encoding",
  });

  const headers = createStreamingResponseHeaders(upstreamHeaders);

  assert.equal(headers.get("content-length"), null);
  assert.equal(headers.get("content-encoding"), null);
  assert.equal(headers.get("transfer-encoding"), null);
  assert.equal(headers.get("connection"), null);
  assert.equal(headers.get("content-type"), "text/event-stream; charset=utf-8");
  assert.equal(headers.get("cache-control"), "no-cache, no-transform");
  assert.equal(headers.get("x-accel-buffering"), "no");
  assert.equal(headers.get("vary"), "Accept-Encoding");
});
