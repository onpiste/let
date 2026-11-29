/**
 * Base prompt class for all agent prompts
 *
 * This version uses native message types instead of LangChain.
 */

import type { AgentContext } from "@src/background/agent/types";

import { createLogger } from "@cot/extension-logger";

import {
  createHumanMessage,
  type HumanMessage,
  type MessageContentPart,
  type SystemMessage
} from "../messages/types";
import { wrapUntrustedContent } from "../messages/utils";

const logger = createLogger("BasePrompt");

/**
 * Abstract base class for all prompt types
 */
abstract class BasePrompt {
  /**
   * Returns the system message that defines the AI's role and behavior
   * @returns SystemMessage
   */
  abstract getSystemMessage(): SystemMessage;

  /**
   * Returns the user message for the specific prompt type
   * @param context - Optional context data needed for generating the user message
   * @returns HumanMessage
   */
  abstract getUserMessage(context: AgentContext): Promise<HumanMessage>;

  /**
   * Builds the user message containing the browser state
   * @param context - The agent context
   * @returns HumanMessage
   */
  async buildBrowserStateUserMessage(
    context: AgentContext
  ): Promise<HumanMessage> {
    // Force vision off at runtime to avoid legacy local storage values overriding behavior.
    // Previous behavior:
    // const browserState = await context.browserContext.getState(context.options.useVision);
    const browserState = await context.browserContext.getState(false);
    const rawElementsText = browserState.elementTree.clickableElementsToString(
      context.options.includeAttributes
    );

    let formattedElementsText = "";
    if (rawElementsText !== "") {
      const scrollInfo = `[Scroll info of current page] window.scrollY: ${browserState.scrollY}, document.body.scrollHeight: ${browserState.scrollHeight}, window.visualViewport.height: ${browserState.visualViewportHeight}, visual viewport height as percentage of scrollable distance: ${Math.round((browserState.visualViewportHeight / (browserState.scrollHeight - browserState.visualViewportHeight)) * 100)}%\n`;
      logger.info(scrollInfo);
      const elementsText = wrapUntrustedContent(rawElementsText);
      formattedElementsText = `${scrollInfo}[Start of page]\n${elementsText}\n[End of page]\n`;
    } else {
      formattedElementsText = "empty page";
    }

    let stepInfoDescription = "";
    if (context.stepInfo) {
      stepInfoDescription = `Current step: ${context.stepInfo.stepNumber + 1}/${context.stepInfo.maxSteps}`;
    }

    const timeStr = new Date().toISOString().slice(0, 16).replace("T", " "); // Format: YYYY-MM-DD HH:mm
    stepInfoDescription += `Current date and time: ${timeStr}`;

    let actionResultsDescription = "";
    if (context.actionResults.length > 0) {
      for (let i = 0; i < context.actionResults.length; i++) {
        const result = context.actionResults[i];
        if (result.extractedContent) {
          actionResultsDescription += `\nAction result ${i + 1}/${context.actionResults.length}: ${result.extractedContent}`;
        }
        if (result.error) {
          // only use last line of error
          const error = result.error.split("\n").pop();
          actionResultsDescription += `\nAction error ${i + 1}/${context.actionResults.length}: ...${error}`;
        }
      }
    }

    const currentTab = `{id: ${browserState.tabId}, url: ${browserState.url}, title: ${browserState.title}}`;

    // Optimize otherTabs: limit to 10 tabs and simplify information
    const MAX_OTHER_TABS = 10;
    const MAX_TITLE_LENGTH = 60;
    const otherTabs = browserState.tabs
      .filter((tab) => tab.id !== browserState.tabId)
      .slice(0, MAX_OTHER_TABS) // Limit to first 10 tabs
      .map((tab) => {
        try {
          const domain = new URL(tab.url).hostname;
          const truncatedTitle =
            tab.title.length > MAX_TITLE_LENGTH
              ? `${tab.title.substring(0, MAX_TITLE_LENGTH)}...`
              : tab.title;
          // Only show domain and title, not full URL to save tokens
          return `- {id: ${tab.id}, domain: ${domain}, title: ${truncatedTitle}}`;
        } catch {
          // If URL is invalid, just show title
          const truncatedTitle =
            tab.title.length > MAX_TITLE_LENGTH
              ? `${tab.title.substring(0, MAX_TITLE_LENGTH)}...`
              : tab.title;
          return `- {id: ${tab.id}, title: ${truncatedTitle}}`;
        }
      });

    // Add indicator if there are more tabs
    const totalOtherTabs = browserState.tabs.filter(
      (tab) => tab.id !== browserState.tabId
    ).length;
    const otherTabsText =
      otherTabs.length > 0
        ? otherTabs.join("\n") +
          (totalOtherTabs > MAX_OTHER_TABS
            ? `\n  ... and ${totalOtherTabs - MAX_OTHER_TABS} more tabs (not shown)`
            : "")
        : "  (no other tabs)";

    // Add cache summary if there are cached items
    let cacheSummary = "";
    if (context.structuredCache.size > 0) {
      const cacheItems = Array.from(context.structuredCache.values());
      const cacheList = cacheItems
        .map((item) => {
          // Optimize: Show only 50 chars + metadata
          const contentLength =
            typeof item.content === "string"
              ? item.content.length
              : JSON.stringify(item.content).length;
          const contentPreview =
            typeof item.content === "string"
              ? item.content.substring(0, 50) +
                (item.content.length > 50 ? "..." : "")
              : `${JSON.stringify(item.content).substring(0, 50)}...`;
          return `[${item.id}] (${contentLength} chars): ${contentPreview}`;
        })
        .join("\n");

      cacheSummary = `\n--- Cached Content (${cacheItems.length} items) ---\n${cacheList}\n`;
    }

    const stateDescription = `
[Task history memory ends]
[Current state starts here]
The following is one-time information - if you need to remember it write it to memory:
Current tab: ${currentTab}
Other available tabs:
  ${otherTabsText}${cacheSummary}
Interactive elements from top layer of the current page inside the viewport:
${formattedElementsText}
${stepInfoDescription}
${actionResultsDescription}
`;

    // Previous behavior:
    // if (browserState.screenshot && context.options.useVision) {
    if (browserState.screenshot) {
      const content: MessageContentPart[] = [
        { type: "text", text: stateDescription },
        {
          type: "image_url",
          image_url: {
            url: `data:image/jpeg;base64,${browserState.screenshot}`
          }
        }
      ];
      return createHumanMessage(content);
    }

    return createHumanMessage(stateDescription);
  }
}

export { BasePrompt };
