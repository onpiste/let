import { tool, type ToolSet } from "ai";
import { z } from "zod";

import {
  type ApprovalMode,
  BROWSER_LINK_OPS,
  BROWSER_SCREENSHOT_TOOL,
  type BrowserLinkOp,
  screenshotOf
} from "@runlet/shared";

/** The BrowserLink stub, reduced to what the tools use. */
export type BrowserCaller = {
  call(
    operation: BrowserLinkOp,
    params: Record<string, unknown>
  ): Promise<unknown>;
};

/** Page text is cut here so one page can't flood the context. */
const MAX_TEXT = 12_000;

/** Tools that change the user's browser; they wait for approval. */
export const BROWSER_ACTION_TOOLS = [
  "browserNavigate",
  "browserOpenTab",
  "browserSwitchTab",
  "browserClick",
  "browserType",
  "browserPressKey",
  "browserScroll",
  "browserBack"
] as const;

function asText(result: unknown) {
  const text =
    typeof result === "string" ? result : JSON.stringify(result, null, 1);
  return text.length > MAX_TEXT
    ? `${text.slice(0, MAX_TEXT)}\n…(truncated, ${text.length} chars total)`
    : text;
}

const index = z
  .number()
  .int()
  .describe("The element's [number] from browserState");

/**
 * The user's own browser, through the Runlet extension: their tabs, logins and
 * cookies. Reading is free; anything that changes the browser asks first,
 * unless the user set approvals to "Never ask".
 */
export function browserTools(
  link: BrowserCaller,
  approvalMode: () => ApprovalMode
): ToolSet {
  const run =
    (operation: BrowserLinkOp) => async (params: Record<string, unknown>) =>
      asText(await link.call(operation, params));
  const ask = () => approvalMode() !== "yolo";

  return {
    browserState: tool({
      description:
        "See the user's own browser (Chrome, where they are signed in): the current tab's URL and title, the open tabs, and the page's interactive elements numbered like [12]<button>Buy</button>. Call it before clicking or typing, and again after each action, since numbers change when the page does.",
      inputSchema: z.object({}),
      execute: run(BROWSER_LINK_OPS.state)
    }),
    browserReadPage: tool({
      description:
        "Read the main text of a tab in the user's browser (the current tab when tabId is omitted). Use it to summarize or answer questions about what they have open.",
      inputSchema: z.object({
        tabId: z.number().int().optional().describe("From browserState")
      }),
      execute: run(BROWSER_LINK_OPS.readPage)
    }),
    browserExtractTable: tool({
      description:
        "Scrape a table or repeated list (search results, products, listings) from the current tab of the user's browser: column names and rows. Call again with next: true for the page's next table. Use it when they want data from a page as a table or spreadsheet.",
      inputSchema: z.object({
        next: z
          .boolean()
          .optional()
          .describe("Move to the next table found on the page")
      }),
      execute: run(BROWSER_LINK_OPS.extractTable)
    }),
    [BROWSER_SCREENSHOT_TOOL]: tool({
      description:
        "Take a screenshot of the visible part of the current tab in the user's browser, to see the page as they do (layout, images, charts) or to show them what is open. The user sees it in the chat too. Prefer browserReadPage for text.",
      inputSchema: z.object({}),
      execute: async () => {
        const shot = screenshotOf(
          await link.call(BROWSER_LINK_OPS.screenshot, {})
        );
        if (!shot) throw new Error("The browser sent no screenshot.");
        return shot;
      },
      // The model sees the image itself, not its base64 text.
      toModelOutput: ({ output }) => ({
        type: "content",
        value: [
          {
            type: "file",
            mediaType: output.mediaType,
            data: { type: "data", data: output.data }
          }
        ]
      })
    }),
    browserNavigate: tool({
      description: "Load a URL in the current tab of the user's browser.",
      inputSchema: z.object({ url: z.string().url() }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.navigate)
    }),
    browserOpenTab: tool({
      description: "Open a URL in a new tab of the user's browser.",
      inputSchema: z.object({ url: z.string().url() }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.openTab)
    }),
    browserSwitchTab: tool({
      description: "Switch the user's browser to one of its open tabs.",
      inputSchema: z.object({ tabId: z.number().int() }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.switchTab)
    }),
    browserClick: tool({
      description: "Click an element of the current page by its number.",
      inputSchema: z.object({ index }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.click)
    }),
    browserType: tool({
      description:
        "Type text into an input of the current page, optionally pressing Enter after.",
      inputSchema: z.object({
        index,
        text: z.string(),
        submit: z.boolean().optional()
      }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.type)
    }),
    browserPressKey: tool({
      description:
        "Press keys on the current page, e.g. Enter, Escape, Control+A.",
      inputSchema: z.object({ keys: z.string() }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.pressKey)
    }),
    browserScroll: tool({
      description:
        "Scroll the current page: down or up by one screen, or to the first place a text appears.",
      inputSchema: z.object({
        direction: z.enum(["down", "up"]).optional(),
        text: z.string().optional()
      }),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.scroll)
    }),
    browserBack: tool({
      description: "Go back in the current tab's history.",
      inputSchema: z.object({}),
      needsApproval: ask,
      execute: run(BROWSER_LINK_OPS.back)
    })
  };
}
