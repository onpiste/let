/** Guards and frame shapes shared by the socket and the page commands. */

import browser from "webextension-polyfill";

import {
  BROWSER_METHODS,
  type BrowserErrorCode,
  type BrowserMethod,
  type ExtensionHello,
  type PageText,
  type ScrapeTable
} from "@cot/shared";

export class CommandError extends Error {
  constructor(
    readonly code: BrowserErrorCode,
    message: string
  ) {
    super(message);
    this.name = "CommandError";
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

export function isPageText(value: unknown): value is PageText {
  return (
    isRecord(value) &&
    typeof value.url === "string" &&
    typeof value.title === "string" &&
    typeof value.text === "string"
  );
}

export function isScrapeTable(value: unknown): value is ScrapeTable {
  return (
    isRecord(value) &&
    typeof value.url === "string" &&
    typeof value.title === "string" &&
    typeof value.tableIndex === "number" &&
    typeof value.tableCount === "number" &&
    isStringArray(value.fields) &&
    Array.isArray(value.rows) &&
    value.rows.every(isStringArray) &&
    typeof value.totalRows === "number"
  );
}

export function asMethod(value: unknown): BrowserMethod | null {
  return typeof value === "string" &&
    (BROWSER_METHODS as readonly string[]).includes(value)
    ? (value as BrowserMethod)
    : null;
}

export function hello(): ExtensionHello {
  return {
    type: "hello",
    version: browser.runtime.getManifest().version,
    driver: "chrome",
    capabilities: {
      screenshot: false,
      trustedInput: false,
      frames: false,
      scrape: true
    }
  };
}
