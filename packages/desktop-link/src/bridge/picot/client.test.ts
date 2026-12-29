import { describe, expect, it, vi } from "vitest";

import { PicotClient } from "./client";

const endpoint = { origin: "http://127.0.0.1:57620", token: "t0k" };

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

describe("PicotClient", () => {
  it("sends the control token and JSON bodies", async () => {
    const fetchImpl = vi.fn(async () => reply(200, { instanceId: "i1" }));
    const client = new PicotClient(endpoint, fetchImpl);
    await expect(client.startTask("/code/app", "do it")).resolves.toEqual({
      instanceId: "i1"
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      "http://127.0.0.1:57620/v2/remote-control/tasks",
      {
        method: "POST",
        headers: {
          "x-picot-control": "t0k",
          "content-type": "application/json"
        },
        body: JSON.stringify({ projectPath: "/code/app", prompt: "do it" })
      }
    );
  });

  it("escapes ids and explains a session that ended", async () => {
    const fetchImpl = vi.fn(async (_url: string | URL | Request) =>
      reply(404, { error: { code: "session_not_running" } })
    );
    const client = new PicotClient(endpoint, fetchImpl);
    await expect(client.read("a/b", 5)).rejects.toThrow("not running any more");
    expect(fetchImpl.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:57620/v2/remote-control/sessions/a%2Fb?limit=5"
    );
  });

  it("reports other refusals with their message", async () => {
    const client = new PicotClient(
      endpoint,
      vi.fn(async () =>
        reply(401, { error: { code: "remote_control_token_required" } })
      )
    );
    await expect(client.abort("i1")).rejects.toThrow(
      "Picot refused (401): remote_control_token_required"
    );
  });
});
