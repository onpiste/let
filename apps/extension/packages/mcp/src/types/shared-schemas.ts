import { z } from "zod";

// Shared message schemas between MCP and extension
// These ensure consistent message structure and avoid key/payload mismatches

// Navigation schemas
const NavigateMessageSchema = z.object({
  url: z.string().url().describe("The URL to navigate to")
});

export const GoBackMessageSchema = z.object({});

export const GoForwardMessageSchema = z.object({});

export const RefreshPageMessageSchema = z.object({});

// Interaction schemas
export const ClickMessageSchema = z.object({
  element: z.string().describe("Human-readable element description"),
  ref: z
    .string()
    .describe("Exact target element reference from the page snapshot")
});

const HoverMessageSchema = z.object({
  element: z.string().describe("Human-readable element description"),
  ref: z
    .string()
    .describe("Exact target element reference from the page snapshot")
});

export const TypeMessageSchema = z.object({
  element: z.string().describe("Human-readable element description"),
  ref: z
    .string()
    .describe("Exact target element reference from the page snapshot"),
  text: z.string().describe("Text to type into the element"),
  submit: z
    .boolean()
    .optional()
    .default(false)
    .describe("Whether to submit entered text (press Enter after)")
});

export const SendKeysMessageSchema = z.object({
  keys: z
    .string()
    .describe(
      "Keys to send to the page (supports key combinations like Control+A)"
    )
});

export const SelectOptionMessageSchema = z.object({
  element: z.string().describe("Human-readable element description"),
  ref: z
    .string()
    .describe("Exact target element reference from the page snapshot"),
  values: z
    .array(z.string())
    .describe("Array of values to select in the dropdown")
});

// Keyboard schemas
export const PressKeyMessageSchema = z.object({
  key: z
    .string()
    .describe("Name of the key to press or a character to generate")
});

// Scrolling schemas
export const ScrollToPercentMessageSchema = z.object({
  yPercent: z
    .number()
    .min(0)
    .max(100)
    .describe("Percentage of page/element to scroll to (0-100)"),
  elementRef: z
    .string()
    .optional()
    .describe("Element reference to scroll within (optional)")
});

export const ScrollByMessageSchema = z.object({
  y: z.number().describe("Number of pixels to scroll vertically"),
  elementRef: z
    .string()
    .optional()
    .describe("Element reference to scroll within (optional)")
});

export const ScrollToTextMessageSchema = z.object({
  text: z.string().describe("Text to scroll to"),
  nth: z
    .number()
    .optional()
    .default(1)
    .describe("Which occurrence of the text to scroll to (1-based)")
});

// Waiting schemas
export const WaitMessageSchema = z.object({
  time: z.number().min(0).describe("The time to wait in seconds")
});

export const WaitForElementMessageSchema = z.object({
  element: z.string().describe("Element description to wait for"),
  ref: z.string().describe("Element reference to wait for"),
  timeout: z
    .number()
    .optional()
    .default(5000)
    .describe("Timeout in milliseconds")
});

// Screenshot and snapshot schemas
export const ScreenshotMessageSchema = z.object({
  fullPage: z
    .boolean()
    .optional()
    .default(false)
    .describe("Whether to take a full page screenshot")
});

export const SnapshotMessageSchema = z.object({});

// Console and debugging schemas
export const GetConsoleLogsMessageSchema = z.object({
  msgType: z
    .string()
    .optional()
    .describe(
      "Filter console logs by message type (log, error, warn, info, debug, trace, dir, dirxml, table, clear, startGroup, startGroupCollapsed, endGroup, assert, profile, profileEnd, count, timeEnd)"
    )
});

// Tab management schemas
export const SwitchTabMessageSchema = z.object({
  tabId: z.number().describe("ID of the tab to switch to")
});

export const OpenTabMessageSchema = z.object({
  url: z.string().url().describe("URL to open in the new tab")
});

export const CloseTabMessageSchema = z.object({
  tabId: z.number().describe("ID of the tab to close")
});

export const GetTabsMessageSchema = z.object({});

// State and information schemas
export const GetStateMessageSchema = z.object({
  useVision: z
    .boolean()
    .optional()
    .default(false)
    .describe("Whether to include visual information"),
  cacheClickableElementsHashes: z
    .boolean()
    .optional()
    .default(false)
    .describe("Whether to cache clickable element hashes")
});

export const GetUrlMessageSchema = z.object({});

export const GetTitleMessageSchema = z.object({});

// Task execution schema
export const RunTaskMessageSchema = z.object({
  task: z
    .string()
    .describe("The task description to be completed by the agent"),
  context: z.string().optional().describe("Additional context for the task")
});

// Type exports for use in tools
type NavigateMessage = z.infer<typeof NavigateMessageSchema>;
type GoBackMessage = z.infer<typeof GoBackMessageSchema>;
type GoForwardMessage = z.infer<typeof GoForwardMessageSchema>;
type RefreshPageMessage = z.infer<typeof RefreshPageMessageSchema>;
type ClickMessage = z.infer<typeof ClickMessageSchema>;
type HoverMessage = z.infer<typeof HoverMessageSchema>;
type TypeMessage = z.infer<typeof TypeMessageSchema>;
type SendKeysMessage = z.infer<typeof SendKeysMessageSchema>;
type SelectOptionMessage = z.infer<typeof SelectOptionMessageSchema>;
type PressKeyMessage = z.infer<typeof PressKeyMessageSchema>;
type ScrollToPercentMessage = z.infer<typeof ScrollToPercentMessageSchema>;
type ScrollByMessage = z.infer<typeof ScrollByMessageSchema>;
type ScrollToTextMessage = z.infer<typeof ScrollToTextMessageSchema>;
type WaitMessage = z.infer<typeof WaitMessageSchema>;
type WaitForElementMessage = z.infer<typeof WaitForElementMessageSchema>;
type ScreenshotMessage = z.infer<typeof ScreenshotMessageSchema>;
type SnapshotMessage = z.infer<typeof SnapshotMessageSchema>;
type GetConsoleLogsMessage = z.infer<typeof GetConsoleLogsMessageSchema>;
type SwitchTabMessage = z.infer<typeof SwitchTabMessageSchema>;
type OpenTabMessage = z.infer<typeof OpenTabMessageSchema>;
type CloseTabMessage = z.infer<typeof CloseTabMessageSchema>;
type GetTabsMessage = z.infer<typeof GetTabsMessageSchema>;
type GetStateMessage = z.infer<typeof GetStateMessageSchema>;
type GetUrlMessage = z.infer<typeof GetUrlMessageSchema>;
type GetTitleMessage = z.infer<typeof GetTitleMessageSchema>;
type RunTaskMessage = z.infer<typeof RunTaskMessageSchema>;
