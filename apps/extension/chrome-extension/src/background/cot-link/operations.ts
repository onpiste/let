import { BROWSER_LINK_OPS, type BrowserLinkOp } from "@cot/shared";

import type BrowserContext from "../browser/context";
import {
  extractMainContent,
  getYouTubeTranscriptData,
  isYouTubeVideoPage
} from "../browser/dom/service";
import type { RpcHandler } from "../mcp/host-manager";
import { extractTable } from "./table";

/** What the operations need from the service worker. */
export type OperationDeps = {
  browserContext: BrowserContext;
  /** The extension's own agent (RunTaskHandler.handleRunTask). */
  runTask: RpcHandler;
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

/**
 * Runs one BrowserLink operation from Cot (see BROWSER_LINK_OPS in
 * @cot/shared) on the user's browser, with the same page primitives the
 * extension's Navigator agent uses.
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
    case BROWSER_LINK_OPS.readPage: {
      const tabId = await tabOf(params, deps);
      const tab = await chrome.tabs.get(tabId);
      // A video page's words are in its transcript, not its HTML.
      if (tab.url && isYouTubeVideoPage(tab.url)) {
        return await getYouTubeTranscriptData(tabId);
      }
      return await extractMainContent(tabId, { format: "markdown" });
    }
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
    case BROWSER_LINK_OPS.task: {
      const response = await deps.runTask({
        id: crypto.randomUUID(),
        method: "run_task",
        params: { task: str(params, "task") }
      });
      if (response.error) throw new Error(response.error.message);
      return response.result;
    }
    default:
      throw new Error(`Unknown browser operation: ${String(operation)}`);
  }
}
