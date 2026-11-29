import type { PageSource } from "@cot/shared";

import {
  extractMainContent,
  getYouTubeTranscriptData,
  isYouTubeVideoPage
} from "./browser/dom/service";

/** The side panel's request for a tab's text (Ask mode, summaries). */
export const GET_PAGE_CONTENT = "GET_PAGE_CONTENT";

/**
 * A tab's readable text: a video's transcript, or the page as markdown.
 * The same extraction Cot's browserReadPage uses, without the round trip.
 */
export async function readPageContent(tabId: number): Promise<PageSource> {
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
