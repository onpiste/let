import {
  createMcpHandler,
  isLegacyRequest,
  type McpServer,
  WebStandardStreamableHTTPServerTransport
} from "@modelcontextprotocol/server";

/**
 * What lets every MCP client in, not only the strict ones: CORS for
 * browser-based clients (MCP Inspector, web agents), and a lenient `Accept`.
 * The spec has clients accept both JSON and SSE, but many send only
 * `application/json`, `*\/*` or nothing, and the SDK answers those with 406.
 */

const BOTH = "application/json, text/event-stream";

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers":
    "content-type, accept, authorization, mcp-protocol-version, mcp-session-id, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version",
  "access-control-max-age": "86400"
};

/** The CORS preflight answer. */
export function preflight(): Response {
  return new Response(null, { status: 204, headers: CORS });
}

/** `response` with CORS headers added. */
export function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

/**
 * Serves one MCP request. A client that did not ask for SSE gets a plain JSON
 * body (our tools send no progress, so nothing is lost); one that did gets the
 * SDK's usual handling.
 */
export async function serveMcp(
  request: Request,
  build: () => McpServer
): Promise<Response> {
  const accept = request.headers.get("accept") ?? "";
  const wantsSse = accept.includes("text/event-stream");
  const headers = new Headers(request.headers);
  headers.set("accept", BOTH);
  const normalized = new Request(request, { headers });

  if (
    !wantsSse &&
    request.method === "POST" &&
    (await isLegacyRequest(normalized))
  ) {
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true
    });
    await build().connect(transport);
    return transport.handleRequest(normalized);
  }
  return createMcpHandler(build).fetch(normalized);
}
