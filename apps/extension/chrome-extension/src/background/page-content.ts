import type { PageSource } from "@runlet/shared";

import {
  extractMainContent,
  getYouTubeTranscriptData,
  isYouTubeVideoPage
} from "./browser/dom/service";
import { filterExternalContent } from "./services/guardrails";

/** The side panel's request for a tab's text (Ask mode, summaries). */
export const GET_PAGE_CONTENT = "GET_PAGE_CONTENT";

/**
 * A tab's readable text for Runlet: a video's transcript, or the page as
 * markdown. Used by the side panel and by Runlet's browserReadPage tool.
 */
export async function readPageContent(tabId: number): Promise<PageSource> {
  const page = await extract(tabId);
  // The text goes into Runlet's context, so prompt-injection attempts are
  // replaced with markers. Not strict: the user asked about this page, and
  // its emails and numbers are part of what they want read.
  return { ...page, content: filterExternalContent(page.content, false) };
}

async function extract(tabId: number): Promise<PageSource> {
  const tab = await chrome.tabs.get(tabId);
  if (tab.url && isYouTubeVideoPage(tab.url)) {
    try {
      const { title, url, content } = await getYouTubeTranscriptData(tabId);
      return { title, url, content };
    } catch {
      // No transcript (captions off, still loading): read the page instead.
    }
  }
  const { title, url, content } = await extractMainContent(tabId, {
    format: "markdown"
  });
  return { title, url, content };
}
