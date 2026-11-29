import { z } from "zod";

export interface ActionSchema {
  name: string;
  description: string;
  schema: z.ZodType;
}

/**
 * Registry of all action schemas
 * This allows easy iteration over all schemas without manually maintaining exports
 */
export const actionSchemaRegistry = {
  done: {
    name: "done",
    description: "Complete task",
    schema: z.object({
      text: z.string().describe("Completion message with all findings"),
      success: z.boolean().describe("Whether task completed successfully"),
      cache_ids: z.array(z.string()).describe("Specific cache IDs to include")
    })
  },
  search_google: {
    name: "search_google",
    description:
      "Search the query in Google in the current tab, the query should be a search query like humans search in Google, concrete and not vague or super long. More the single most important items.",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      query: z.string()
    })
  },
  go_to_url: {
    name: "go_to_url",
    description: "Navigate to URL in the current tab",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      url: z.string()
    })
  },
  go_back: {
    name: "go_back",
    description: "Go back to the previous page",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action")
    })
  },
  click_element: {
    name: "click_element",
    description: "Click element by index",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z.number().int().describe("index of the element"),
      xpath: z.string().nullable().optional().describe("xpath of the element")
    })
  },
  input_text: {
    name: "input_text",
    description: "Input text into an interactive input element",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z.number().int().describe("index of the element"),
      text: z.string().describe("text to input"),
      xpath: z.string().nullable().optional().describe("xpath of the element")
    })
  },
  switch_tab: {
    name: "switch_tab",
    description: "Switch to tab by tab id",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      tab_id: z.number().int().describe("id of the tab to switch to")
    })
  },
  open_tab: {
    name: "open_tab",
    description: "Open URL in new tab",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      url: z.string().describe("url to open")
    })
  },
  close_tab: {
    name: "close_tab",
    description: "Close tab by tab id",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      tab_id: z.number().int().describe("id of the tab")
    })
  },
  cache_content: {
    name: "cache_content",
    description:
      "Cache what you have found so far from the current page for future use",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      content: z.string().describe("content to cache")
    })
  },
  scroll_to_percent: {
    name: "scroll_to_percent",
    description:
      "Scrolls to a particular vertical percentage of the document or an element. If no index of element is specified, scroll the whole document.",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      yPercent: z
        .number()
        .int()
        .describe(
          "percentage to scroll to - min 0, max 100; 0 is top, 100 is bottom"
        ),
      index: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("index of the element")
    })
  },
  scroll_to_top: {
    name: "scroll_to_top",
    description: "Scroll the document in the window or an element to the top",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("index of the element")
    })
  },
  scroll_to_bottom: {
    name: "scroll_to_bottom",
    description:
      "Scroll the document in the window or an element to the bottom",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("index of the element")
    })
  },
  previous_page: {
    name: "previous_page",
    description:
      "Scroll the document in the window or an element to the previous page. If no index is specified, scroll the whole document.",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("index of the element")
    })
  },
  next_page: {
    name: "next_page",
    description:
      "Scroll the document in the window or an element to the next page. If no index is specified, scroll the whole document.",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("index of the element")
    })
  },
  scroll_to_text: {
    name: "scroll_to_text",
    description:
      "If you dont find something which you want to interact with in current viewport, try to scroll to it",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      text: z.string().describe("text to scroll to"),
      nth: z
        .number()
        .int()
        .min(1)
        .default(1)
        .describe(
          "which occurrence of the text to scroll to (1-indexed, default: 1)"
        )
    })
  },
  send_keys: {
    name: "send_keys",
    description:
      "Send strings of special keys like Backspace, Insert, PageDown, Delete, Enter. Shortcuts such as `Control+o`, `Control+Shift+T` are supported as well. This gets used in keyboard press. Be aware of different operating systems and their shortcuts",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      keys: z.string().describe("keys to send")
    })
  },
  get_dropdown_options: {
    name: "get_dropdown_options",
    description: "Get all options from a native dropdown",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z.number().int().describe("index of the dropdown element")
    })
  },
  select_dropdown_option: {
    name: "select_dropdown_option",
    description:
      "Select dropdown option for interactive element index by the text of the option you want to select",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      index: z.number().int().describe("index of the dropdown element"),
      text: z.string().describe("text of the option")
    })
  },
  wait: {
    name: "wait",
    description:
      "Wait for x seconds default 3, do NOT use this action unless user asks to wait explicitly",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      seconds: z.number().int().default(3).describe("amount of seconds")
    })
  },
  go_forward: {
    name: "go_forward",
    description: "Go forward to the next page",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action")
    })
  },
  refresh_page: {
    name: "refresh_page",
    description: "Refresh the current page",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action")
    })
  },
  press_key: {
    name: "press_key",
    description: "Press a single key on the keyboard",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      key: z.string().describe("key to press")
    })
  },
  scroll_by: {
    name: "scroll_by",
    description: "Scroll by a specified number of pixels",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      y: z
        .number()
        .int()
        .describe("pixels to scroll (positive = down, negative = up)"),
      index: z
        .number()
        .int()
        .nullable()
        .optional()
        .describe("index of the element")
    })
  },
  get_tabs: {
    name: "get_tabs",
    description: "Get information about all open browser tabs",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action")
    })
  },
  get_url: {
    name: "get_url",
    description: "Get the current page URL",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action")
    })
  },
  get_title: {
    name: "get_title",
    description: "Get the current page title",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action")
    })
  },
  screenshot: {
    name: "screenshot",
    description: "Take a screenshot of the current page",
    schema: z.object({
      intent: z.string().default("").describe("purpose of this action"),
      fullPage: z
        .boolean()
        .default(false)
        .describe("whether to capture full page")
    })
  }
} as const satisfies Record<string, ActionSchema>;
