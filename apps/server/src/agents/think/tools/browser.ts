import { tool } from "ai";
import { z } from "zod";

import type { BrowserCapabilities } from "@cot/shared";

import type { BrowserHost } from "../../browser/host";

/**
 * The browser the user is actually sitting in. The extension holds the
 * socket; these tools call it over Durable Object RPC. They only read the
 * page, so they need no approval.
 */
export function browserTools(
  host: DurableObjectStub<BrowserHost>,
  capabilities: BrowserCapabilities
) {
  return {
    browserTabs: tool({
      description:
        "List the tabs open in the user's own Chrome or Firefox, with their titles and URLs. Use it to find the page the user means before reading it. Fails with a clear message when the Cot browser extension is not connected.",
      inputSchema: z.object({}),
      execute: async () => {
        const tabs = await host.tabs();
        // A hundred tabs are plenty to identify the page; the full list would
        // only flood the model's context.
        return tabs.slice(0, 100);
      }
    }),

    browserRead: tool({
      description:
        "Read the visible text of the active tab in the user's own browser. Use it before summarising a page, answering a question about it, or deciding whether to scrape a table. Returns the URL, title and text.",
      inputSchema: z.object({}),
      execute: async () => host.read()
    }),

    ...(capabilities.scrape
      ? {
          browserScrape: tool({
            description:
              "Extract a table from the active tab in the user's own browser. Without tableIndex it picks the table with the most cells. Returns the column names and rows; use it for lists, prices and comparison tables rather than asking the user to copy them.",
            inputSchema: z.object({
              tableIndex: z
                .number()
                .int()
                .min(0)
                .optional()
                .describe(
                  "Which table to read, 0-based, as listed by a previous call. Omit for the largest table."
                ),
              maxRows: z
                .number()
                .int()
                .min(1)
                .max(500)
                .optional()
                .describe("Give up after this many rows (default 200).")
            }),
            execute: async (params) => host.scrape(params)
          })
        }
      : {})
  };
}
