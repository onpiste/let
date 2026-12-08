import type { McpServer } from "@modelcontextprotocol/server";

import { CAMPGROUNDS_HTML } from "./campgrounds-html";

/** Hosts cache widgets by URI: bump the version whenever the HTML changes. */
const CAMPGROUNDS_WIDGET = "ui://widget/campgrounds-v1.html";

const MIME = "text/html;profile=mcp-app";
const PHOTOS = "https://img.hipcamp.com";

/** `_meta` for a tool whose result the campground cards render. */
export const campgroundsToolMeta = {
  ui: { resourceUri: CAMPGROUNDS_WIDGET },
  // ChatGPT's older alias for ui.resourceUri.
  "openai/outputTemplate": CAMPGROUNDS_WIDGET,
  "openai/toolInvocation/invoking": "Searching Hipcamp…",
  "openai/toolInvocation/invoked": "Found campgrounds"
};

export function registerCampgroundsWidget(server: McpServer) {
  server.registerResource(
    "campground-cards",
    CAMPGROUNDS_WIDGET,
    { title: "Campground cards", mimeType: MIME },
    (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: MIME,
          text: CAMPGROUNDS_HTML,
          _meta: {
            // The widget only loads photos; it makes no network requests.
            ui: { csp: { resourceDomains: [PHOTOS], connectDomains: [] } },
            "openai/widgetCSP": {
              resource_domains: [PHOTOS],
              connect_domains: [],
              redirect_domains: ["https://www.hipcamp.com"]
            },
            "openai/widgetDescription":
              "Cards for each campground with photos, price and rating; the person can page through photos and open Hipcamp to book."
          }
        }
      ]
    })
  );
}
