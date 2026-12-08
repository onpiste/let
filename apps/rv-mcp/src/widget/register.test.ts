import { Client } from "@modelcontextprotocol/client";
import { InMemoryTransport, McpServer } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vitest";

import {
  campgroundsToolMeta,
  registerWidgets,
  sitesToolMeta
} from "./register";

async function connect() {
  const server = new McpServer({ name: "test", version: "0" });
  registerWidgets(server, "https://rv-mcp.test");
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: "test", version: "0" });
  await client.connect(clientSide);
  return client;
}

describe("widget resources", () => {
  it("serves the page each tool points at", async () => {
    const client = await connect();
    const reads = await Promise.all(
      [campgroundsToolMeta, sitesToolMeta].map((meta) =>
        client.readResource({ uri: meta.ui.resourceUri })
      )
    );
    for (const { contents } of reads) {
      expect(contents[0]?.mimeType).toBe("text/html;profile=mcp-app");
    }
  });

  // ChatGPT keeps a cached tool list after a deploy and asks for the widget
  // URI it already knows; "Resource not found" left the cards to time out.
  it("still serves widget URIs from earlier versions", async () => {
    const client = await connect();
    const uris = [
      "ui://widget/campgrounds-v1.html",
      "ui://widget/campgrounds-v2.html",
      "ui://widget/campgrounds-v3.html",
      "ui://widget/campgrounds-v4.html",
      "ui://widget/campgrounds-v5.html",
      "ui://widget/campgrounds-v6.html",
      "ui://widget/rv-sites-v1.html",
      "ui://widget/rv-sites-v2.html",
      "ui://widget/rv-sites-v3.html",
      "ui://widget/rv-sites-v4.html",
      "ui://widget/rv-sites-v5.html"
    ];
    const reads = await Promise.all(
      uris.map((uri) => client.readResource({ uri }))
    );
    reads.forEach(({ contents }, i) => {
      expect(contents[0]?.uri).toBe(uris[i]);
      expect(contents[0]?.mimeType).toBe("text/html;profile=mcp-app");
    });
  });

  it("lists only the current versions", async () => {
    const client = await connect();
    const { resources } = await client.listResources();
    const current = [
      campgroundsToolMeta.ui.resourceUri,
      sitesToolMeta.ui.resourceUri
    ];
    expect(resources).toHaveLength(current.length);
    expect(resources.map((r) => r.uri)).toEqual(
      expect.arrayContaining(current)
    );
  });
});
