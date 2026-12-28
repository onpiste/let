import type { ToolExecutionOptions } from "ai";
import { describe, expect, it, vi } from "vitest";

import type { ApprovalMode } from "@runlet/shared";

import { BROWSER_ACTION_TOOLS, browserTools } from "./tools";

// Trust boundary: a minimal call context; the tools read none of it.
const options = {
  toolCallId: "t",
  messages: []
} as unknown as ToolExecutionOptions<never>;

function setup(mode: ApprovalMode, result: unknown = "ok") {
  const call = vi.fn(async () => result);
  return { call, tools: browserTools({ call }, () => mode) };
}

describe("browser tools", () => {
  it("reads without approval and asks before actions", async () => {
    const { tools } = setup("auto");
    const needs = async (name: string) => {
      const approval = tools[name]?.needsApproval;
      return typeof approval === "function"
        ? await approval({}, options)
        : Boolean(approval);
    };
    expect(await needs("browserState")).toBe(false);
    expect(await needs("browserReadPage")).toBe(false);
    expect(await needs("browserExtractTable")).toBe(false);
    const actions = await Promise.all(BROWSER_ACTION_TOOLS.map(needs));
    expect(actions.every(Boolean)).toBe(true);
  });

  it("runs actions without asking in Never ask mode", async () => {
    const { tools } = setup("yolo");
    const approval = tools.browserClick?.needsApproval;
    expect(
      typeof approval === "function" ? await approval({}, options) : approval
    ).toBe(false);
  });

  it("sends the operation and its parameters to the browser", async () => {
    const { tools, call } = setup("yolo", { ok: true });
    const output = await tools.browserClick?.execute?.({ index: 3 }, options);
    expect(call).toHaveBeenCalledWith("click", { index: 3 });
    expect(output).toContain('"ok": true');
  });

  it("cuts long page text", async () => {
    const { tools } = setup("auto", "x".repeat(20_000));
    const output = await tools.browserReadPage?.execute?.({}, options);
    expect(String(output).length).toBeLessThan(13_000);
    expect(String(output)).toContain("truncated");
  });

  it("shows the model the screenshot as an image", async () => {
    const shot = { mediaType: "image/jpeg", data: "abc" };
    const { tools, call } = setup("auto", shot);
    const screenshot = tools.browserScreenshot;
    expect(screenshot?.needsApproval).toBeUndefined();
    const output = await screenshot?.execute?.({}, options);
    expect(call).toHaveBeenCalledWith("screenshot", {});
    expect(output).toEqual(shot);
    expect(
      await screenshot?.toModelOutput?.({ toolCallId: "t", input: {}, output })
    ).toEqual({
      type: "content",
      value: [
        {
          type: "file",
          mediaType: "image/jpeg",
          data: { type: "data", data: "abc" }
        }
      ]
    });
  });

  it("fails when the browser sends no image", async () => {
    const { tools } = setup("auto", "nope");
    await expect(
      tools.browserScreenshot?.execute?.({}, options)
    ).rejects.toThrow("no screenshot");
  });
});
