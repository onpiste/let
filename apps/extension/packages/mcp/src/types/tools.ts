import { BROWSER_OPERATIONS } from "@/constants/browser-operations";
import { z } from "zod";

import {
  ClickMessageSchema,
  CloseTabMessageSchema,
  GetConsoleLogsMessageSchema,
  GetStateMessageSchema,
  GetTabsMessageSchema,
  GetTitleMessageSchema,
  GetUrlMessageSchema,
  GoBackMessageSchema,
  GoForwardMessageSchema,
  OpenTabMessageSchema,
  PressKeyMessageSchema,
  RefreshPageMessageSchema,
  RunTaskMessageSchema,
  ScreenshotMessageSchema,
  ScrollByMessageSchema,
  ScrollToPercentMessageSchema,
  ScrollToTextMessageSchema,
  SelectOptionMessageSchema,
  SendKeysMessageSchema,
  SnapshotMessageSchema,
  SwitchTabMessageSchema,
  TypeMessageSchema,
  WaitForElementMessageSchema,
  WaitMessageSchema
} from "./shared-schemas";

// Tool schemas for the Cot extension - using shared message schemas

export const GoBackToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GO_BACK),
  description: z.literal("Go back to the previous page"),
  arguments: GoBackMessageSchema
});

export const GoForwardToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GO_FORWARD),
  description: z.literal("Go forward to the next page"),
  arguments: GoForwardMessageSchema
});

export const RefreshPageToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.REFRESH),
  description: z.literal("Refresh the current page"),
  arguments: RefreshPageMessageSchema
});

export const WaitToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.WAIT),
  description: z.literal("Wait for a specified time in seconds"),
  arguments: WaitMessageSchema
});

export const PressKeyToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.PRESS_KEY),
  description: z.literal("Press a key on the keyboard"),
  arguments: PressKeyMessageSchema
});

export const SendKeysToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SEND_KEYS),
  description: z.literal(
    "Send keys to the page (supports key combinations like Control+A)"
  ),
  arguments: SendKeysMessageSchema
});

export const TypeToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.TYPE),
  description: z.literal("Type text into editable element"),
  arguments: TypeMessageSchema
});

export const SnapshotToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SNAPSHOT),
  description: z.literal("Capture accessibility snapshot of the current page"),
  arguments: SnapshotMessageSchema
});

export const ClickToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.CLICK),
  description: z.literal("Perform click on a web page"),
  arguments: ClickMessageSchema
});

export const SelectOptionToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SELECT_OPTION),
  description: z.literal("Select an option in a dropdown"),
  arguments: SelectOptionMessageSchema
});

export const ScrollToPercentToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SCROLL_TO_PERCENT),
  description: z.literal("Scroll to a percentage of the page or element"),
  arguments: ScrollToPercentMessageSchema
});

export const ScrollByToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SCROLL_BY),
  description: z.literal("Scroll by a specified number of pixels"),
  arguments: ScrollByMessageSchema
});

export const ScrollToTextToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SCROLL_TO_TEXT),
  description: z.literal("Scroll to text on the page"),
  arguments: ScrollToTextMessageSchema
});

export const WaitForElementToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.WAIT_FOR_ELEMENT),
  description: z.literal("Wait for an element to appear on the page"),
  arguments: WaitForElementMessageSchema
});

export const RunTaskToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.RUN_TASK),
  description: z.literal(
    "Request the agent to complete a task within the browser environment"
  ),
  arguments: RunTaskMessageSchema
});

export const GetConsoleLogsToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GET_CONSOLE_LOGS),
  description: z.literal("Get the console logs from the browser"),
  arguments: GetConsoleLogsMessageSchema
});

export const ScreenshotToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SCREENSHOT),
  description: z.literal("Take a screenshot of the current page"),
  arguments: ScreenshotMessageSchema
});

export const SwitchTabToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.SWITCH_TAB),
  description: z.literal("Switch to a different browser tab"),
  arguments: SwitchTabMessageSchema
});

export const OpenTabToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.OPEN_TAB),
  description: z.literal("Open a new browser tab"),
  arguments: OpenTabMessageSchema
});

export const CloseTabToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.CLOSE_TAB),
  description: z.literal("Close a browser tab"),
  arguments: CloseTabMessageSchema
});

export const GetTabsToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GET_TABS),
  description: z.literal("Get information about all open browser tabs"),
  arguments: GetTabsMessageSchema
});

export const GetStateToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GET_STATE),
  description: z.literal(
    "Get the current browser state including page information"
  ),
  arguments: GetStateMessageSchema
});

export const GetUrlToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GET_URL),
  description: z.literal("Get the current page URL"),
  arguments: GetUrlMessageSchema
});

export const GetTitleToolSchema = z.object({
  name: z.literal(BROWSER_OPERATIONS.GET_TITLE),
  description: z.literal("Get the current page title"),
  arguments: GetTitleMessageSchema
});
