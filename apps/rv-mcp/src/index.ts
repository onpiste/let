import { createMcpHandler } from "@modelcontextprotocol/server";

import type { HipcampConfig } from "./hipcamp/client";
import { buildServer } from "./server";

/**
 * A stateless MCP server over Streamable HTTP at /mcp, with no sign-in, so
 * ChatGPT (Settings → Apps → Create, or developer mode) can add it by URL.
 */

const BEACON_MAX = 1500;

/**
 * A widget's lifecycle beacon (see TELEMETRY in widget/shell.ts), logged as
 * is so Workers Logs shows how far the widget got inside the host.
 */
function widgetLog(url: URL): Response {
  const detail = url.searchParams.get("d")?.slice(0, BEACON_MAX) ?? "";
  // oxlint-disable-next-line no-console -- Workers Logs is this server's only log sink, and a beacon is not a warning.
  console.info(JSON.stringify({ scope: "rv-mcp.widget", detail }));
  return new Response(null, {
    status: 204,
    headers: { "cache-control": "no-store" }
  });
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === "/widget-log") return widgetLog(url);
    if (pathname === "/mcp") {
      if (!env.HIPCAMP_API_KEY) {
        return new Response("HIPCAMP_API_KEY is not set.", { status: 503 });
      }
      const config: HipcampConfig = {
        apiKey: env.HIPCAMP_API_KEY,
        searchHash: env.HIPCAMP_SEARCH_HASH,
        sitesHash: env.HIPCAMP_SITES_HASH
      };
      return createMcpHandler(() => buildServer(config, url.origin)).fetch(
        request
      );
    }
    if (pathname === "/") {
      return new Response("RV campsite search MCP server. Connect to /mcp.");
    }
    return new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;
