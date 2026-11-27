/**
 * Browser operation constants for MCP server
 *
 * This file defines the core browser operation names that are used across
 * MCP tools and Chrome extension RPC methods to avoid duplication.
 */

// Core browser operation names
export const BROWSER_OPERATIONS = {
  // Core onpiste operations
  RUN_TASK: "run_task",
  NAVIGATE_TO: "navigate_to",

  // Navigation operations
  GO_BACK: "browser_go_back",
  GO_FORWARD: "browser_go_forward",
  REFRESH: "browser_refresh",

  // Interaction operations
  CLICK: "browser_click",
  SELECT_OPTION: "browser_select_option",

  // Keyboard operations
  PRESS_KEY: "browser_press_key",
  SEND_KEYS: "browser_send_keys",
  TYPE: "browser_type",

  // Scroll operations
  SCROLL_TO_PERCENT: "browser_scroll_to_percent",
  SCROLL_BY: "browser_scroll_by",
  SCROLL_TO_TEXT: "browser_scroll_to_text",

  // Wait operations
  WAIT: "browser_wait",
  WAIT_FOR_ELEMENT: "browser_wait_for_element",

  // Tab management operations
  SWITCH_TAB: "browser_switch_tab",
  OPEN_TAB: "browser_open_tab",
  CLOSE_TAB: "browser_close_tab",
  GET_TABS: "browser_get_tabs",

  // State operations
  GET_STATE: "browser_get_state",
  GET_URL: "browser_get_url",
  GET_TITLE: "browser_get_title",
  SNAPSHOT: "browser_snapshot",

  // Custom operations
  SCREENSHOT: "browser_screenshot",
  GET_CONSOLE_LOGS: "browser_get_console_logs",
} as const;

// Type definitions
export type BrowserOperation = (typeof BROWSER_OPERATIONS)[keyof typeof BROWSER_OPERATIONS];
