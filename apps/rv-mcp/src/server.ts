import { McpServer } from "@modelcontextprotocol/server";

import type { HipcampConfig } from "./hipcamp/client";
import { registerGetRvSites } from "./tools/get-rv-sites";
import { registerSearchRvSites } from "./tools/search-rv-sites";
import { registerWidgets } from "./widget/register";

/**
 * The MCP server: both tools and their widgets. Built fresh per request;
 * `origin` is the URL it is served from, for the widgets' beacons.
 */
export function buildServer(config: HipcampConfig, origin: string) {
  const server = new McpServer({ name: "rv-campsites", version: "0.1.0" });
  registerSearchRvSites(server, config);
  registerGetRvSites(server, config);
  registerWidgets(server, origin);
  return server;
}
