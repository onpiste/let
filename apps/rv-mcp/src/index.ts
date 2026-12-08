import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";

import type { HipcampConfig } from "./hipcamp/client";
import { registerGetRvSites } from "./tools/get-rv-sites";
import { registerSearchRvSites } from "./tools/search-rv-sites";
import { registerCampgroundsWidget } from "./widget/register";

/**
 * A stateless MCP server over Streamable HTTP at /mcp, with no sign-in, so
 * ChatGPT (Settings → Apps → Create, or developer mode) can add it by URL.
 */

function buildServer(config: HipcampConfig) {
  const server = new McpServer({ name: "rv-campsites", version: "0.1.0" });
  registerSearchRvSites(server, config);
  registerGetRvSites(server, config);
  registerCampgroundsWidget(server);
  return server;
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname === "/mcp") {
      if (!env.HIPCAMP_API_KEY) {
        return new Response("HIPCAMP_API_KEY is not set.", { status: 503 });
      }
      const config: HipcampConfig = {
        apiKey: env.HIPCAMP_API_KEY,
        searchHash: env.HIPCAMP_SEARCH_HASH,
        sitesHash: env.HIPCAMP_SITES_HASH
      };
      return createMcpHandler(() => buildServer(config)).fetch(request);
    }
    if (pathname === "/") {
      return new Response("RV campsite search MCP server. Connect to /mcp.");
    }
    return new Response("Not found", { status: 404 });
  }
} satisfies ExportedHandler<Env>;
