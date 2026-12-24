import {
  BROWSER_LINK_OPS,
  type BrowserLinkOp,
  type BrowserScreenshot
} from "@cot/shared";

import type BrowserContext from "../browser/context";
import { readPageContent } from "../page-content";
import { readPosts } from "./posts";
import { extractTable } from "./table";

/** What the operations need from the service worker. */
export type OperationDeps = {
  browserContext: BrowserContext;
};

type Params = Record<string, unknown>;

function num(params: Params, key: string) {
  const value = params[key];
  if (typeof value !== "number") throw new Error(`${key} must be a number`);
  return value;
}

function str(params: Params, key: string) {
  const value = params[key];
  if (typeof value !== "string" || value === "") {
    throw new Error(`${key} must be a non-empty string`);
  }
  return value;
}

async function state({ browserContext }: OperationDeps) {
  const current = await browserContext.getState(false);
  return {
    tabId: current.tabId,
    url: current.url,
    title: current.title,
    tabs: current.tabs,
    elements: current.elementTree.clickableElementsToString([
      "title",
      "type",
      "name",
      "role",
      "aria-label",
      "placeholder",
      "value",
      "alt",
      "href"
    ]),
    scroll: {
      y: current.scrollY,
      height: current.scrollHeight,
      viewport: current.visualViewportHeight
    }
  };
}

/** `params.tabId`, or the tab the agent is working in. */
async function tabOf(params: Params, { browserContext }: OperationDeps) {
  return typeof params.tabId === "number"
    ? params.tabId
    : (await browserContext.getCurrentPage()).tabId;
}

async function element({ browserContext }: OperationDeps, index: number) {
  const page = await browserContext.getCurrentPage();
  const current = await page.getState();
  const node = current.selectorMap.get(index);
  if (!node) {
    throw new Error(`No element [${index}]; call browserState again.`);
  }
  return { page, node };
}

/** Lower than the vision agent's 80: it is stored in the chat. */
const SCREENSHOT_QUALITY = 60;

async function screenshot({
  browserContext
}: OperationDeps): Promise<BrowserScreenshot> {
  const page = await browserContext.getCurrentPage();
  const data = await page.takeScreenshot(false, SCREENSHOT_QUALITY);
  if (!data) throw new Error("Couldn't capture the tab.");
  return { mediaType: "image/jpeg", data };
}

/**
 * Runs one BrowserLink operation from Cot (see BROWSER_LINK_OPS in
 * @cot/shared) on the user's browser with the extension's page primitives.
 */
export async function runOperation(
  operation: BrowserLinkOp,
  params: Params,
  deps: OperationDeps
): Promise<unknown> {
  const { browserContext } = deps;
  switch (operation) {
    case BROWSER_LINK_OPS.state:
      return await state(deps);
    case BROWSER_LINK_OPS.readPage:
      return await readPageContent(await tabOf(params, deps));
    case BROWSER_LINK_OPS.extractTable:
      return await extractTable(
        await tabOf(params, deps),
        params.next === true
      );
    case BROWSER_LINK_OPS.navigate:
      await browserContext.navigateTo(str(params, "url"));
      return "Loaded.";
    case BROWSER_LINK_OPS.openTab: {
      const page = await browserContext.openTab(str(params, "url"));
      return { tabId: page.tabId };
    }
    case BROWSER_LINK_OPS.switchTab:
      await browserContext.switchTab(num(params, "tabId"));
      return "Switched.";
    case BROWSER_LINK_OPS.click: {
      const { page, node } = await element(deps, num(params, "index"));
      await page.clickElementNode(false, node);
      return `Clicked [${String(params.index)}].`;
    }
    case BROWSER_LINK_OPS.type: {
      const { page, node } = await element(deps, num(params, "index"));
      await page.inputTextElementNode(false, node, str(params, "text"));
      if (params.submit === true) await page.sendKeys("Enter");
      return `Typed into [${String(params.index)}].`;
    }
    case BROWSER_LINK_OPS.pressKey:
      await (
        await browserContext.getCurrentPage()
      ).sendKeys(str(params, "keys"));
      return "Pressed.";
    case BROWSER_LINK_OPS.scroll: {
      const page = await browserContext.getCurrentPage();
      if (typeof params.text === "string" && params.text) {
        const found = await page.scrollToText(params.text);
        return found ? "Scrolled to the text." : "Text not found.";
      }
      if (params.direction === "up") await page.scrollToPreviousPage();
      else await page.scrollToNextPage();
      return "Scrolled.";
    }
    case BROWSER_LINK_OPS.back:
      await (await browserContext.getCurrentPage()).goBack();
      return "Went back.";
    case BROWSER_LINK_OPS.screenshot:
      return await screenshot(deps);
    case BROWSER_LINK_OPS.readPosts:
      return await readPosts(params, browserContext.getConfig());
    default:
      throw new Error(`Unknown browser operation: ${String(operation)}`);
  }
}
