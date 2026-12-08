import {
  type McpServer,
  type ReadResourceResult,
  ResourceTemplate
} from "@modelcontextprotocol/server";

import { CAMPGROUNDS_HTML } from "./campgrounds-html";
import { SITES_HTML } from "./sites-html";

const MIME = "text/html;profile=mcp-app";
const PHOTOS = "https://img.hipcamp.com";

type Widget = {
  name: string;
  /** Hosts cache widgets by URI: bump the version whenever the HTML changes. */
  uri: string;
  /** Matches every version of `uri`, for clients still holding an old one. */
  anyVersion: string;
  title: string;
  html: string;
  description: string;
  invoking: string;
  invoked: string;
};

const CAMPGROUNDS: Widget = {
  name: "campground-cards",
  uri: "ui://widget/campgrounds-v3.html",
  anyVersion: "ui://widget/campgrounds-{version}.html",
  title: "Campground cards",
  html: CAMPGROUNDS_HTML,
  description:
    "Cards for each campground with photos, price and rating; the person can page through photos and open Hipcamp to book.",
  invoking: "Searching Hipcamp…",
  invoked: "Found campgrounds"
};

const SITES: Widget = {
  name: "rv-site-cards",
  uri: "ui://widget/rv-sites-v2.html",
  anyVersion: "ui://widget/rv-sites-{version}.html",
  title: "RV site cards",
  html: SITES_HTML,
  description:
    "Cards for each RV site with photos, max rig length, hookups, availability and price; the person can page through photos and open Hipcamp to book.",
  invoking: "Checking sites…",
  invoked: "Listed RV sites"
};

/** `_meta` for a tool whose result `widget` renders. */
function toolMeta(widget: Widget) {
  return {
    ui: { resourceUri: widget.uri },
    // ChatGPT's older alias for ui.resourceUri.
    "openai/outputTemplate": widget.uri,
    "openai/toolInvocation/invoking": widget.invoking,
    "openai/toolInvocation/invoked": widget.invoked
  };
}

export const campgroundsToolMeta = toolMeta(CAMPGROUNDS);
export const sitesToolMeta = toolMeta(SITES);

function contents(widget: Widget, uri: URL): ReadResourceResult {
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: MIME,
        text: widget.html,
        _meta: {
          // The widgets only load photos; they make no network requests.
          ui: { csp: { resourceDomains: [PHOTOS], connectDomains: [] } },
          "openai/widgetCSP": {
            resource_domains: [PHOTOS],
            connect_domains: [],
            redirect_domains: ["https://www.hipcamp.com"]
          },
          "openai/widgetDescription": widget.description
        }
      }
    ]
  };
}

export function registerWidgets(server: McpServer) {
  for (const widget of [CAMPGROUNDS, SITES]) {
    const config = { title: widget.title, mimeType: MIME };
    server.registerResource(widget.name, widget.uri, config, (uri) =>
      contents(widget, uri)
    );
    // A client that cached the tool list before a version bump still asks
    // for the old URI; "Resource not found" leaves its widget hanging until
    // it times out. Serve the current page under every version instead.
    server.registerResource(
      `${widget.name}-any-version`,
      new ResourceTemplate(widget.anyVersion, { list: undefined }),
      config,
      (uri) => contents(widget, uri)
    );
  }
}
