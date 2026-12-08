import {
  type McpServer,
  type ReadResourceResult,
  ResourceTemplate
} from "@modelcontextprotocol/server";

import { campgroundsHtml } from "./campgrounds-html";
import { sitesHtml } from "./sites-html";

const MIME = "text/html;profile=mcp-app";
const PHOTOS = "https://img.hipcamp.com";

type Widget = {
  name: string;
  /** Hosts cache widgets by URI: bump the version whenever the HTML changes. */
  uri: string;
  /** Matches every version of `uri`, for clients still holding an old one. */
  anyVersion: string;
  title: string;
  html: (logUrl: string) => string;
  description: string;
  invoking: string;
  invoked: string;
};

const CAMPGROUNDS: Widget = {
  name: "campground-cards",
  uri: "ui://widget/campgrounds-v5.html",
  anyVersion: "ui://widget/campgrounds-{version}.html",
  title: "Campground cards",
  html: campgroundsHtml,
  description:
    "Cards for each campground with photos, price and rating; the person can page through photos and open Hipcamp to book.",
  invoking: "Searching Hipcamp…",
  invoked: "Found campgrounds"
};

const SITES: Widget = {
  name: "rv-site-cards",
  uri: "ui://widget/rv-sites-v4.html",
  anyVersion: "ui://widget/rv-sites-{version}.html",
  title: "RV site cards",
  html: sitesHtml,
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

function contents(
  widget: Widget,
  uri: URL,
  origin: string
): ReadResourceResult {
  return {
    contents: [
      {
        uri: uri.href,
        mimeType: MIME,
        text: widget.html(`${origin}/widget-log`),
        _meta: {
          // Photos, plus this server for the widgets' lifecycle beacons
          // (image requests); they make no other network requests.
          ui: {
            csp: { resourceDomains: [PHOTOS, origin], connectDomains: [] }
          },
          "openai/widgetCSP": {
            resource_domains: [PHOTOS, origin],
            connect_domains: [],
            redirect_domains: ["https://www.hipcamp.com"]
          },
          "openai/widgetDescription": widget.description
        }
      }
    ]
  };
}

/** `origin` is this server's, where the widgets send their beacons. */
export function registerWidgets(server: McpServer, origin: string) {
  for (const widget of [CAMPGROUNDS, SITES]) {
    const config = { title: widget.title, mimeType: MIME };
    server.registerResource(widget.name, widget.uri, config, (uri) =>
      contents(widget, uri, origin)
    );
    // A client that cached the tool list before a version bump still asks
    // for the old URI; "Resource not found" leaves its widget hanging until
    // it times out. Serve the current page under every version instead.
    server.registerResource(
      `${widget.name}-any-version`,
      new ResourceTemplate(widget.anyVersion, { list: undefined }),
      config,
      (uri) => contents(widget, uri, origin)
    );
  }
}
