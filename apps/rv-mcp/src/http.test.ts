import { describe, expect, it } from "vitest";

import { preflight, serveMcp, withCors } from "./http";
import { buildServer } from "./server";

/** Clients in the wild, by the Accept header they send. */
const build = () =>
  buildServer(
    { apiKey: "test", searchHash: "s", sitesHash: "t" },
    "https://rv-mcp.test"
  );

function post(body: unknown, accept?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json"
  };
  if (accept !== undefined) headers.accept = accept;
  return new Request("https://rv-mcp.test/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  });
}

const INIT = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "1" }
  }
};
const LIST = { jsonrpc: "2.0", id: 2, method: "tools/list" };

describe("serveMcp", () => {
  it.each([
    ["application/json", "application/json"],
    ["*/*", "*/*"],
    ["no Accept header", undefined]
  ])("answers a client that sends %s with plain JSON", async (_, accept) => {
    const responses = await Promise.all(
      [INIT, LIST].map((body) => serveMcp(post(body, accept), build))
    );
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain(
        "application/json"
      );
    }
    const bodies = (await Promise.all(
      responses.map((response) => response.json())
    )) as { result?: unknown }[];
    for (const body of bodies) expect(body.result).toBeDefined();
  });

  it.each(["text/event-stream", "application/json, text/event-stream"])(
    "streams to a client that accepts %s",
    async (accept) => {
      const response = await serveMcp(post(LIST, accept), build);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("search_rv_sites");
    }
  );
});

describe("CORS", () => {
  it("answers the preflight and marks responses", async () => {
    expect(preflight().status).toBe(204);
    const response = withCors(
      await serveMcp(post(LIST, "application/json"), build)
    );
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.get("access-control-expose-headers")).toContain(
      "mcp-session-id"
    );
  });
});
