import { createLogger } from "@runlet/extension-logger";

import { isNewTabPage } from "../util";
import type { ViewportInfo } from "./history/view";
import type {
  BuildDomTreeArgs,
  BuildDomTreeResult,
  RawDomElementNode,
  RawDomTreeNode
} from "./raw_types";
import {
  type DOMBaseNode,
  DOMElementNode,
  type DOMState,
  DOMTextNode
} from "./views";

const logger = createLogger("DOMService");

function isNotNull<T>(item: T | null | undefined): item is T {
  return item != null;
}

interface ReadabilityResult {
  title: string;
  content: string;
  textContent: string;
  length: number;
  excerpt: string;
  byline: string;
  dir: string;
  siteName: string;
  lang: string;
  publishedTime: string;
}

interface FrameInfo {
  frameId: number;
  computedHeight: number;
  computedWidth: number;
  href: string | null;
  name: string | null;
  title: string | null;
}

declare global {
  interface Window {
    buildDomTree: (args: BuildDomTreeArgs) => RawDomTreeNode | null;
    turn2Markdown: (selector?: string) => string;
    parserReadability: () => ReadabilityResult | null;
    getYouTubeTranscript: () => Promise<{
      title: string;
      transcript: [string, string][];
    }>;
    __youtubeTranscriptLoaded?: boolean;
  }
}

/**
 * Get the markdown content for the current page.
 * @param tabId - The ID of the tab to get the markdown content for.
 * @param selector - The selector to get the markdown content for. If not provided, the body of the entire page will be converted to markdown.
 * @returns The markdown content for the selected element on the current page.
 */
async function getMarkdownContent(
  tabId: number,
  selector?: string
): Promise<string> {
  try {
    await injectBuildDomTreeScripts(tabId);

    const results = await chrome.scripting.executeScript({
      target: { tabId: tabId },
      func: (sel) => {
        return window.turn2Markdown(sel);
      },
      args: [selector || ""] // Pass the selector as an argument
    });

    const result = results[0]?.result;
    if (!result) {
      throw new Error("Failed to get markdown content");
    }
    return result;
  } catch (error) {
    logger.error("Error getting markdown content:", error);
    throw new Error(
      `Failed to get markdown content: ${error instanceof Error ? error.message : "Unknown error"}`,
      { cause: error }
    );
  }
}

/**
 * Get the readability content for the current page.
 * @param tabId - The ID of the tab to get the readability content for.
 * @returns The readability content for the current page.
 */
async function getReadabilityContent(
  tabId: number
): Promise<ReadabilityResult> {
  try {
    await injectBuildDomTreeScripts(tabId);

    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        return window.parserReadability();
      }
    });

    const result = results[0]?.result;
    if (!result) {
      throw new Error("Failed to get readability content");
    }
    return result;
  } catch (error) {
    logger.error("Error getting readability content:", error);
    throw new Error(
      `Failed to get readability content: ${error instanceof Error ? error.message : "Unknown error"}`,
      { cause: error }
    );
  }
}

/**
 * Extract clean, main content from a page using multiple strategies
 * @param tabId - The ID of the tab to extract content from
 * @param options - Extraction options
 * @returns Extracted content with metadata
 */
export async function extractMainContent(
  tabId: number,
  options: {
    format?: "text" | "markdown" | "html";
    maxLength?: number;
    includeMetadata?: boolean;
  } = {}
): Promise<{
  content: string;
  title: string;
  url: string;
  length: number;
  excerpt: string;
  metadata?: {
    author?: string;
    publishedTime?: string;
    siteName?: string;
    lang?: string;
  };
}> {
  const {
    format = "text",
    maxLength = 50000,
    includeMetadata = true
  } = options;

  try {
    await injectBuildDomTreeScripts(tabId);

    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: (opts) => {
        // Get page metadata first
        const title = document.title || "Untitled Page";
        const url = window.location.href;

        let content = "";
        let excerpt = "";

        // Extract content based on format
        if (opts.format === "markdown") {
          content = window.turn2Markdown();
          excerpt =
            content.length > 200 ? `${content.substring(0, 200)}...` : content;
        } else if (opts.format === "html") {
          // Use readability parser for HTML content
          const readabilityResult = window.parserReadability();
          if (readabilityResult) {
            content = readabilityResult.content;
            excerpt = readabilityResult.excerpt;
          }
        } else {
          // Default to text format
          const readabilityResult = window.parserReadability();
          if (readabilityResult) {
            content = readabilityResult.content;
            excerpt = readabilityResult.excerpt;
          }
        }

        // Limit content length
        if (content.length > opts.maxLength) {
          content = `${content.substring(0, opts.maxLength)}...`;
        }

        // Get metadata if requested
        let metadata = {};
        if (opts.includeMetadata) {
          const readabilityResult = window.parserReadability();
          if (readabilityResult) {
            metadata = {
              author: readabilityResult.byline,
              publishedTime: readabilityResult.publishedTime,
              siteName: readabilityResult.siteName,
              lang: readabilityResult.lang
            };
          }
        }

        return {
          content,
          title,
          url,
          length: content.length,
          excerpt:
            excerpt ||
            (content.length > 200
              ? `${content.substring(0, 200)}...`
              : content),
          metadata: opts.includeMetadata ? metadata : undefined
        };
      },
      args: [{ format, maxLength, includeMetadata }]
    });

    const result = results[0]?.result;
    if (!result) {
      throw new Error("Failed to extract main content");
    }

    return result;
  } catch (error) {
    logger.error("Error extracting main content:", error);
    throw new Error(
      `Failed to extract main content: ${error instanceof Error ? error.message : "Unknown error"}`,
      { cause: error }
    );
  }
}

/**
 * Get the clickable elements for the current page.
 * @param tabId - The ID of the tab to get the clickable elements for.
 * @param url - The URL of the page.
 * @param showHighlightElements - Whether to show the highlight elements.
 * @param focusElement - The element to focus on.
 * @param viewportExpansion - The viewport expansion to use.
 * @returns A DOMState object containing the clickable elements for the current page.
 */
export async function getClickableElements(
  tabId: number,
  url: string,
  showHighlightElements = true,
  focusElement = -1,
  viewportExpansion = 0,
  debugMode = false
): Promise<DOMState> {
  const [elementTree, selectorMap] = await _buildDomTree(
    tabId,
    url,
    showHighlightElements,
    focusElement,
    viewportExpansion,
    debugMode
  );
  return { elementTree, selectorMap };
}

async function _buildDomTree(
  tabId: number,
  url: string,
  showHighlightElements = true,
  focusElement = -1,
  viewportExpansion = 0,
  debugMode = false
): Promise<[DOMElementNode, Map<number, DOMElementNode>]> {
  // If URL is provided and it's about:blank, return a minimal DOM tree
  if (isNewTabPage(url) || url.startsWith("chrome://")) {
    const elementTree = new DOMElementNode({
      tagName: "body",
      xpath: "",
      attributes: {},
      children: [],
      isVisible: false,
      isInteractive: false,
      isTopElement: false,
      isInViewport: false,
      parent: null
    });
    return [elementTree, new Map<number, DOMElementNode>()];
  }

  await injectBuildDomTreeScripts(tabId);

  const mainFrameResult = await chrome.scripting.executeScript({
    target: { tabId },
    func: (args) => {
      // Access buildDomTree from the window context of the target page
      return window.buildDomTree(args);
    },
    args: [
      {
        showHighlightElements,
        focusHighlightIndex: focusElement,
        viewportExpansion,
        startId: 0,
        startHighlightIndex: 0,
        debugMode
      }
    ]
  });

  // First cast to unknown, then to BuildDomTreeResult
  let mainFramePage = mainFrameResult[0]
    ?.result as unknown as BuildDomTreeResult;
  if (!mainFramePage?.map || !mainFramePage.rootId) {
    throw new Error(
      "Failed to build DOM tree: No result returned or invalid structure"
    );
  }

  if (debugMode && mainFramePage.perfMetrics) {
    logger.debug(
      "DOM Tree Building Performance Metrics (main-frame):",
      mainFramePage.perfMetrics
    );
  }

  // If the root frame was unable to parse child iframes (e.g. cross-origin frame policies),
  // We'd need to detect that  here, build the DOM tree there for each subframe, and construct it here.
  const visibleIframesFailedLoading =
    _visibleIFramesFailedLoading(mainFramePage);
  const visibleIframesFailedLoadingCount = Object.values(
    visibleIframesFailedLoading
  ).length;
  if (visibleIframesFailedLoadingCount > 0) {
    const tabFrames = await chrome.webNavigation.getAllFrames({ tabId });
    const subFrames = (tabFrames ?? [])
      .filter((frame) => frame.frameId !== mainFrameResult[0].frameId)
      .sort();

    // Get sub-frames info, so that we can run the buildDomTree only on the frames that failed,
    // to avoid double parsing & highlighting on the frames that succeeded.
    const frameInfoResultsRaw = await Promise.all(
      subFrames.map(async (frame) => {
        const result = await chrome.scripting.executeScript({
          target: { tabId, frameIds: [frame.frameId] },
          func: (frameId) => ({
            frameId,
            computedHeight: window.innerHeight,
            computedWidth: window.innerWidth,
            href: window.location.href,
            name: window.name,
            title: document.title
          }),
          args: [frame.frameId]
        });
        return result[0].result;
      })
    );
    const frameInfoResults = frameInfoResultsRaw.filter(isNotNull);

    const frameTreeResult = await constructFrameTree(
      tabId,
      showHighlightElements,
      focusElement,
      viewportExpansion,
      debugMode,
      mainFramePage,
      frameInfoResults,
      _getMaxID(mainFramePage),
      _getMaxHighlighIndex(mainFramePage)
    );
    mainFramePage = frameTreeResult.resultPage;
  }

  return _constructDomTree(mainFramePage);
}

async function constructFrameTree(
  tabId: number,
  showHighlightElements = true,
  focusElement = -1,
  viewportExpansion = 0,
  debugMode = false,
  parentFramePage: BuildDomTreeResult,
  allFramesInfo: FrameInfo[],
  startingNodeId: number,
  startingHighlightIndex: number
): Promise<{
  maxNodeId: number;
  maxHighlightIndex: number;
  resultPage: BuildDomTreeResult;
}> {
  const parentIframesFailedLoading =
    _visibleIFramesFailedLoading(parentFramePage);
  const failedLoadingFrames = allFramesInfo.filter((frameInfo) => {
    return (
      _locateMatchingIframeNode(parentIframesFailedLoading, frameInfo) != null
    );
  });
  const parentIframesFailedCount = Object.values(
    parentIframesFailedLoading
  ).length;
  if (parentIframesFailedCount > failedLoadingFrames.length) {
    logger.warning(
      "Failed to locate some iframes that failed to load:",
      parentIframesFailedCount,
      "vs",
      failedLoadingFrames.length
    );
  }

  let maxNodeId = startingNodeId;
  let maxHighlightIndex = startingHighlightIndex;

  for (const subFrame of failedLoadingFrames) {
    // Processing one frame at a time, to start from the proper highlightIndex and element id.
    const subFrameResult = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [subFrame.frameId] },
      func: (args) => {
        // Access buildDomTree from the window context of the target page
        return window.buildDomTree({ ...args });
      },
      args: [
        {
          showHighlightElements,
          focusHighlightIndex: focusElement,
          viewportExpansion,
          startId: maxNodeId + 1,
          startHighlightIndex: maxHighlightIndex + 1,
          debugMode
        }
      ]
    });

    const subFramePage = subFrameResult[0]
      ?.result as unknown as BuildDomTreeResult;
    if (!subFramePage?.map || !subFramePage.rootId) {
      throw new Error(
        "Failed to build DOM tree: No result returned or invalid structure"
      );
    }
    if (debugMode && subFramePage.perfMetrics) {
      logger.debug(
        `DOM Tree Building Performance Metrics (sub-frame${subFrameResult[0].frameId}):`,
        subFramePage.perfMetrics
      );
    }
    if (!subFramePage.rootId) {
      continue;
    }

    maxNodeId = _getMaxID(subFramePage, maxNodeId);
    maxHighlightIndex = _getMaxHighlighIndex(subFramePage, maxHighlightIndex);

    // Expand lookup map to subframe elements
    parentFramePage.map = {
      ...parentFramePage.map,
      ...subFramePage.map
    };

    // Question: should we verify by checking subFrame.parentFrameId to ensure it's the correct parent to this subframe?
    const iframeNode = _locateMatchingIframeNode(
      parentIframesFailedLoading,
      subFrame
    );
    if (iframeNode == null) {
      const subFrameRootElement = subFramePage.map[subFramePage.rootId];
      console.warn(
        "Cannot locate the iframe node for:",
        subFrame,
        "with root element:",
        subFrameRootElement
      );
    } else {
      // Stiching together subframe DOM results with the main frame result
      // while keeping the subset of iframe node trees, that succeded to load their contents.
      iframeNode.children.push(subFramePage.rootId);
    }

    const childrenIframesFailedLoading =
      _visibleIFramesFailedLoading(subFramePage);
    const childrenIframesFailedCount = Object.values(
      childrenIframesFailedLoading
    ).length;
    if (childrenIframesFailedCount > 0) {
      const result = await constructFrameTree(
        tabId,
        showHighlightElements,
        focusElement,
        viewportExpansion,
        debugMode,
        subFramePage,
        allFramesInfo,
        maxNodeId,
        maxHighlightIndex
      );
      maxNodeId = Math.max(maxNodeId, result.maxNodeId);
      maxHighlightIndex = Math.max(maxHighlightIndex, result.maxHighlightIndex);
    }
  }

  return {
    maxNodeId,
    maxHighlightIndex,
    resultPage: parentFramePage
  };
}

function _getMaxHighlighIndex(
  result: BuildDomTreeResult,
  priorMaxHighlightIndex?: number
): number {
  return Math.max(
    priorMaxHighlightIndex ?? -1,
    ...Object.values(_getRawDomTreeNodes(result))
      .filter((node) => node.highlightIndex != null)
      .map((node) => node.highlightIndex ?? -1)
  );
}

function _getMaxID(result: BuildDomTreeResult, priorMaxId?: number): number {
  return Math.max(priorMaxId ?? -1, Number.parseInt(result.rootId, 10));
}

// If stiching happens to the wrong iframe (XPath or CSS lookup),
// 'locateElement' function wouldn't be able to find & interact with these visible elements.
function _locateMatchingIframeNode(
  iframeNodes: Record<string, RawDomElementNode>,
  frameInfo: FrameInfo,
  strictComparison = true
): RawDomElementNode | undefined {
  const result = Object.values(iframeNodes).find((iframeNode) => {
    const frameHeight = Number.parseInt(
      iframeNode.attributes.computedHeight,
      10
    );
    const frameWidth = Number.parseInt(iframeNode.attributes.computedWidth, 10);
    const frameName = iframeNode.attributes.name;
    const frameUrl = iframeNode.attributes.src;
    const frameTitle = iframeNode.attributes.title;
    let heightMatch = false;
    let widthMatch = false;
    const nameMatch =
      !frameName || !frameInfo.name || frameInfo.name === frameName;
    let urlMatch: boolean;
    let titleMatch: boolean;
    if (strictComparison) {
      heightMatch = frameInfo.computedHeight === frameHeight;
      widthMatch = frameInfo.computedWidth === frameWidth;
      urlMatch = !frameUrl || !frameInfo.href || frameInfo.href === frameUrl;
      titleMatch =
        !frameTitle || !frameInfo.title || frameInfo.title === frameTitle;
    } else {
      const heightDifference = Math.abs(frameInfo.computedHeight - frameHeight);
      heightMatch =
        heightDifference < 10 ||
        heightDifference / Math.max(frameInfo.computedHeight, frameHeight, 1) <
          0.1;
      const widthDifference = Math.abs(frameInfo.computedWidth - frameWidth);
      widthMatch =
        widthDifference < 10 ||
        widthDifference / Math.max(frameInfo.computedWidth, frameWidth, 1) <
          0.1;
      urlMatch = true;
      titleMatch = true;
    }
    return heightMatch && widthMatch && nameMatch && urlMatch && titleMatch;
  });
  if (result == null && strictComparison) {
    return _locateMatchingIframeNode(iframeNodes, frameInfo, false);
  }
  return result;
}

function _getRawDomTreeNodes(
  result: BuildDomTreeResult,
  tagName?: string
): Record<string, RawDomElementNode> {
  const nodes: Record<string, RawDomElementNode> = {};
  for (const [id, nodeData] of Object.entries(result.map)) {
    if (
      nodeData == null ||
      ("type" in nodeData && nodeData.type === "TEXT_NODE")
    ) {
      continue;
    }
    const elementData = nodeData as Exclude<RawDomTreeNode, { type: string }>;
    if (tagName != null && tagName !== elementData.tagName) {
      continue;
    }
    nodes[id] = elementData;
  }
  return nodes;
}

function _visibleIFramesFailedLoading(
  result: BuildDomTreeResult
): Record<string, RawDomElementNode> {
  const iframeNodes = _getRawDomTreeNodes(result, "iframe");
  return Object.fromEntries(
    Object.entries(iframeNodes).filter(([, iframeNode]) => {
      const error = iframeNode.attributes.error;
      const height = Number.parseInt(iframeNode.attributes.computedHeight, 10);
      const width = Number.parseInt(iframeNode.attributes.computedWidth, 10);
      const skipped = iframeNode.attributes.skipped;

      // Only consider iframes that have errors AND are visible AND not skipped
      return error != null && height > 1 && width > 1 && !skipped;
    })
  );
}

/**
 * Constructs a DOM tree from the evaluated page data.
 * @param evalPage - The result of building the DOM tree.
 * @returns A tuple containing the DOM element tree and selector map.
 */
function _constructDomTree(
  evalPage: BuildDomTreeResult
): [DOMElementNode, Map<number, DOMElementNode>] {
  const jsNodeMap = evalPage.map;
  const jsRootId = evalPage.rootId;

  const selectorMap = new Map<number, DOMElementNode>();
  const nodeMap: Record<string, DOMBaseNode> = {};

  // First pass: create all nodes
  for (const [id, nodeData] of Object.entries(jsNodeMap)) {
    const [node] = _parse_node(nodeData);
    if (node === null) {
      continue;
    }

    nodeMap[id] = node;

    // Add to selector map if it has a highlight index
    if (
      node instanceof DOMElementNode &&
      node.highlightIndex !== undefined &&
      node.highlightIndex !== null
    ) {
      selectorMap.set(node.highlightIndex, node);
    }
  }

  // Second pass: build the tree structure
  for (const [id, node] of Object.entries(nodeMap)) {
    if (node instanceof DOMElementNode) {
      const nodeData = jsNodeMap[id];
      const childrenIds = "children" in nodeData ? nodeData.children : [];

      for (const childId of childrenIds) {
        if (!(childId in nodeMap)) {
          continue;
        }

        const childNode = nodeMap[childId];

        childNode.parent = node;
        node.children.push(childNode);
      }
    }
  }

  const htmlToDict = nodeMap[jsRootId];

  if (htmlToDict === undefined || !(htmlToDict instanceof DOMElementNode)) {
    throw new Error("Failed to parse HTML to dictionary");
  }

  return [htmlToDict, selectorMap];
}

/**
 * Parse a raw DOM node and return the node object and its children IDs.
 * @param nodeData - The raw DOM node data to parse.
 * @returns A tuple containing the parsed node and an array of child IDs.
 */
function _parse_node(nodeData: RawDomTreeNode): [DOMBaseNode | null, string[]] {
  if (!nodeData) {
    return [null, []];
  }

  // Process text nodes immediately
  if ("type" in nodeData && nodeData.type === "TEXT_NODE") {
    const textNode = new DOMTextNode(nodeData.text, nodeData.isVisible, null);
    return [textNode, []];
  }

  // At this point, nodeData is RawDomElementNode (not a text node)
  // TypeScript needs help to narrow the type
  const elementData = nodeData as Exclude<RawDomTreeNode, { type: string }>;

  // Process viewport info if it exists
  let viewportInfo: ViewportInfo | undefined;
  if (
    "viewport" in nodeData &&
    typeof nodeData.viewport === "object" &&
    nodeData.viewport
  ) {
    const viewportObj = nodeData.viewport as { width: number; height: number };
    viewportInfo = {
      width: viewportObj.width,
      height: viewportObj.height,
      scrollX: 0,
      scrollY: 0
    };
  }

  const elementNode = new DOMElementNode({
    tagName: elementData.tagName,
    xpath: elementData.xpath,
    attributes: elementData.attributes ?? {},
    children: [],
    isVisible: elementData.isVisible ?? false,
    isInteractive: elementData.isInteractive ?? false,
    isTopElement: elementData.isTopElement ?? false,
    isInViewport: elementData.isInViewport ?? false,
    highlightIndex: elementData.highlightIndex ?? null,
    shadowRoot: elementData.shadowRoot ?? false,
    parent: null,
    viewportInfo: viewportInfo
  });

  const childrenIds = elementData.children || [];

  return [elementNode, childrenIds];
}

export async function removeHighlights(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => {
        // Remove the highlight container and all its contents
        const container = document.getElementById(
          "playwright-highlight-container"
        );
        if (container) {
          container.remove();
        }

        // Remove highlight attributes from elements
        const highlightedElements = document.querySelectorAll(
          '[browser-user-highlight-id^="playwright-highlight-"]'
        );
        for (const el of Array.from(highlightedElements)) {
          el.removeAttribute("browser-user-highlight-id");
        }
      }
    });
  } catch (error) {
    logger.error("Failed to remove highlights:", error);
  }
}

/**
 * Get the scroll information for the current page.
 * @param tabId - The ID of the tab to get the scroll information for.
 * @returns A tuple containing the number of pixels above and below the current scroll position.
 */
// export async function getScrollInfo(tabId: number): Promise<[number, number]> {
//   const results = await chrome.scripting.executeScript({
//     target: { tabId: tabId },
//     func: () => {
//       const scroll_y = window.scrollY;
//       const viewport_height = window.innerHeight;
//       const total_height = document.documentElement.scrollHeight;
//       return {
//         pixels_above: scroll_y,
//         pixels_below: total_height - (scroll_y + viewport_height),
//       };
//     },
//   });

//   const result = results[0]?.result;
//   if (!result) {
//     throw new Error('Failed to get scroll information');
//   }
//   return [result.pixels_above, result.pixels_below];
// }

export async function getScrollInfo(
  tabId: number
): Promise<[number, number, number]> {
  const results = await chrome.scripting.executeScript({
    target: { tabId: tabId },
    func: () => {
      const scrollY = window.scrollY;
      const visualViewportHeight =
        window.visualViewport?.height || window.innerHeight;
      const scrollHeight = document.body.scrollHeight;
      return {
        scrollY: scrollY,
        visualViewportHeight: visualViewportHeight,
        scrollHeight: scrollHeight
      };
    }
  });

  const result = results[0]?.result;
  if (!result) {
    throw new Error("Failed to get scroll information");
  }
  return [result.scrollY, result.visualViewportHeight, result.scrollHeight];
}

// Function to check if script is already injected
async function scriptInjectedFrames(
  tabId: number
): Promise<Map<number, boolean>> {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId, allFrames: true },
      func: () => Object.hasOwn(window, "buildDomTree")
    });
    return new Map(
      results.map((result) => [result.frameId, result.result || false])
    );
  } catch (err) {
    console.error("Failed to check script injection status:", err);
    return new Map();
  }
}

// // Function to inject the buildDomTree script
export async function injectBuildDomTreeScripts(tabId: number) {
  try {
    // Check if already injected
    const injectedFrames = await scriptInjectedFrames(tabId);
    if (
      Array.from(injectedFrames.values()).every((injected: boolean) => injected)
    ) {
      return;
    }

    await chrome.scripting.executeScript({
      target: {
        tabId,
        frameIds: Array.from(injectedFrames.keys()).filter(
          (id) => !injectedFrames.get(id)
        )
      },
      files: ["buildDomTree.js"]
    });
  } catch (err) {
    console.error("Failed to inject scripts:", err);
  }
}

/**
 * Inject scraper scripts into the page
 * Used for table extraction and data scraping functionality
 */
export async function injectScraperScripts(tabId: number) {
  try {
    // Check if tab is accessible and not in bfcache
    const tab = await chrome.tabs.get(tabId);
    if (
      !tab.url ||
      tab.url.startsWith("chrome://") ||
      tab.url.startsWith("chrome-extension://")
    ) {
      throw new Error(
        `Cannot inject script into tab ${tabId}: invalid URL ${tab.url}`
      );
    }

    // Try to inject script
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["scraper-inject.js"]
    });

    // Verify script was injected by executing a test function
    // This helps catch cases where injection succeeds but script doesn't execute
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => {
          // Check multiple indicators that script executed
          const checks = {
            scriptLoaded:
              typeof (window as any).__scraperScriptLoaded !== "undefined" &&
              (window as any).__scraperScriptLoaded === true,
            findTablesOnPage:
              typeof (window as any).findTablesOnPage === "function",
            loadTime: (window as any).__scraperScriptLoadTime || null
          };
          return checks;
        }
      });

      const checkResult = results[0]?.result;
      if (!checkResult?.scriptLoaded) {
        console.error(
          `[injectScraperScripts] Script injected but __scraperScriptLoaded flag not set for tab ${tabId}. Script may not have executed.`
        );
        console.error(`[injectScraperScripts] Check result:`, checkResult);
      } else if (!checkResult?.findTablesOnPage) {
        console.warn(
          `[injectScraperScripts] Script loaded but findTablesOnPage function not available for tab ${tabId}`
        );
      }
    } catch (verifyErr) {
      // Verification failed, but script might still work
      console.error(
        `[injectScraperScripts] Could not verify script injection for tab ${tabId}:`,
        verifyErr
      );
    }
  } catch (err) {
    console.error("Failed to inject scraper scripts:", err);
    throw err;
  }
}

/**
 * Inject YouTube transcript script into the page.
 * After injection, window.getYouTubeTranscript() becomes available in the tab.
 * Call it from DevTools console or via chrome.scripting.executeScript.
 */
async function injectYouTubeTranscriptScript(tabId: number) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab.url?.includes("youtube.com")) {
      throw new Error(
        `Cannot inject YouTube transcript script into tab ${tabId}: not a YouTube page (${tab.url})`
      );
    }

    // Check if already injected
    const alreadyInjected = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => !!window.__youtubeTranscriptLoaded
    });

    if (alreadyInjected[0]?.result) {
      logger.info(`YouTube transcript script already injected in tab ${tabId}`);
      return;
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ["youtube-transcript.js"]
    });

    logger.info(`YouTube transcript script injected into tab ${tabId}`);
  } catch (err) {
    logger.error("Failed to inject YouTube transcript script:", err);
    throw err;
  }
}

/**
 * Check if a URL is a YouTube video or shorts page.
 */
export function isYouTubeVideoPage(url: string): boolean {
  try {
    const parsed = new URL(url);
    const isYouTube =
      parsed.hostname === "www.youtube.com" ||
      parsed.hostname === "youtube.com" ||
      parsed.hostname === "m.youtube.com";
    if (!isYouTube) {
      return false;
    }
    // Match /watch?v=..., /shorts/..., or /live/...
    return (
      (parsed.pathname === "/watch" && parsed.searchParams.has("v")) ||
      parsed.pathname.startsWith("/shorts/") ||
      parsed.pathname.startsWith("/live/")
    );
  } catch {
    return false;
  }
}

/**
 * Get YouTube transcript data from a tab.
 * Injects the transcript script if needed, then calls window.getYouTubeTranscript().
 * Returns formatted content suitable for LLM context.
 */
export async function getYouTubeTranscriptData(tabId: number): Promise<{
  content: string;
  title: string;
  url: string;
  sourceType: "youtube-transcript";
  segments: Array<{ startLabel: string; text: string }>;
}> {
  // Ensure the transcript script is injected
  await injectYouTubeTranscriptScript(tabId);

  // Execute getYouTubeTranscript() in the MAIN world
  const results = await chrome.scripting.executeScript({
    target: { tabId },
    world: "MAIN",
    func: () => window.getYouTubeTranscript()
  });

  const data = results[0]?.result;

  if (!data?.transcript || data.transcript.length === 0) {
    throw new Error("No transcript available for this YouTube video");
  }

  const segments = data.transcript
    .map(([startLabel, text]) => ({
      startLabel,
      text: text.trim()
    }))
    .filter((segment) => segment.text.length > 0);

  // Format transcript as readable text: [timestamp] text
  const formattedLines = segments.map(
    (segment) => `[${segment.startLabel}] ${segment.text}`
  );
  const transcriptText = formattedLines.join("\n");

  const content = `Video Title: ${data.title}\n\nTranscript:\n${transcriptText}`;

  // Get the tab URL
  const tab = await chrome.tabs.get(tabId);
  const url = tab.url || "";

  return {
    content,
    title: data.title,
    url,
    sourceType: "youtube-transcript",
    segments
  };
}

/**
 * Wait for page to be fully loaded and stable
 * This is a smart waiting mechanism that combines multiple strategies:
 * 1. Document readyState check
 * 2. Network activity monitoring via DOM mutations
 * 3. Configurable timeout
 *
 * Based on xlab's network monitoring but adapted for Manifest V3
 */
async function waitForPageLoad(
  tabId: number,
  options: {
    minWaitMs?: number; // Minimum wait time before considering page loaded
    maxWaitMs?: number; // Maximum wait time (timeout)
    networkQuietMs?: number; // Time of network inactivity to consider page stable
  } = {}
): Promise<void> {
  const { minWaitMs = 1000, maxWaitMs = 20000, networkQuietMs = 500 } = options;

  const startTime = Date.now();

  // First, wait for minimum time
  await new Promise((resolve) => setTimeout(resolve, minWaitMs));

  try {
    // Inject monitoring script and wait for page stability
    const _results = await chrome.scripting.executeScript({
      target: { tabId },
      func: async (opts: { networkQuietMs: number; maxWaitMs: number }) => {
        // Wait for document ready state
        if (document.readyState !== "complete") {
          await new Promise<void>((resolve) => {
            if (document.readyState === "complete") {
              resolve();
            } else {
              window.addEventListener("load", () => resolve(), { once: true });
            }
          });
        }

        // Monitor DOM mutations to detect ongoing changes
        return new Promise<void>((resolve) => {
          let lastMutationTime = Date.now();
          let checkInterval: NodeJS.Timeout | null = null;
          let mutationObserver: MutationObserver | null = null;

          const cleanup = () => {
            if (checkInterval) {
              clearInterval(checkInterval);
              checkInterval = null;
            }
            if (mutationObserver) {
              mutationObserver.disconnect();
              mutationObserver = null;
            }
          };

          const checkStability = () => {
            const now = Date.now();
            const timeSinceLastMutation = now - lastMutationTime;

            // If no mutations for networkQuietMs, consider page stable
            if (timeSinceLastMutation >= opts.networkQuietMs) {
              cleanup();
              resolve();
            }
          };

          // Set up mutation observer
          mutationObserver = new MutationObserver(() => {
            lastMutationTime = Date.now();
          });

          // Observe DOM changes
          mutationObserver.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true
          });

          // Check stability periodically
          checkInterval = setInterval(checkStability, opts.networkQuietMs);

          // Timeout fallback
          setTimeout(() => {
            cleanup();
            resolve();
          }, opts.maxWaitMs);
        });
      },
      args: [
        { networkQuietMs, maxWaitMs: maxWaitMs - (Date.now() - startTime) }
      ]
    });

    // The result is already resolved since executeScript awaits the function
    // No need to await it again
  } catch (error) {
    logger.error("Error waiting for page load:", error);
    // Don't throw error, just log and continue
  }

  // Ensure we don't exceed max wait time
  const elapsed = Date.now() - startTime;
  if (elapsed > maxWaitMs) {
    logger.warning(
      `Page load wait exceeded max time: ${elapsed}ms > ${maxWaitMs}ms`
    );
  }
}

/**
 * Wait for page load and then execute a callback
 * This is used for actions that trigger page navigation/updates (like clicking next button)
 */
async function waitForPageLoadAfterAction(
  tabId: number,
  action: () => Promise<void>,
  options?: {
    minWaitMs?: number;
    maxWaitMs?: number;
    networkQuietMs?: number;
  }
): Promise<void> {
  // Execute the action
  await action();

  // Wait for page to stabilize
  await waitForPageLoad(tabId, options);
}
