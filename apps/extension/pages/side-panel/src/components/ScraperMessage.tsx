import React from "react";
import type { TabReference } from "../types/tab";
import { ScraperMode } from "./ScraperMode";

interface ScraperMessageProps {
  tabId: number;
  intent?: string;
  isDarkMode?: boolean;
}

/**
 * ScraperMessage component wraps ScraperMode for display in chat message flow
 */
export default function ScraperMessage({ tabId, intent, isDarkMode = false }: ScraperMessageProps) {
  // Get tab info for ScraperMode
  const [currentTab, setCurrentTab] = React.useState<TabReference | undefined>(undefined);

  React.useEffect(() => {
    const getTab = async () => {
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab.id !== undefined && tab.title && tab.url) {
          setCurrentTab({
            id: tab.id,
            title: tab.title,
            url: tab.url,
            favIconUrl: tab.favIconUrl,
          });
        }
      } catch (error) {
        console.error("Failed to get tab for scraper:", error);
      }
    };
    getTab();
  }, [tabId]);

  if (!currentTab) {
    return (
      <div
        className={`rounded-lg border p-4 ${
          isDarkMode ? "border-slate-600 bg-slate-800/50" : "border-gray-200 bg-white"
        }`}
      >
        <div className={`text-sm ${isDarkMode ? "text-slate-400" : "text-gray-600"}`}>
          Loading scraper...
        </div>
      </div>
    );
  }

  return (
    <div
      className={`rounded-lg border shadow-sm overflow-hidden ${
        isDarkMode ? "border-slate-600 bg-slate-800/30" : "border-gray-200 bg-gray-50"
      }`}
    >
      <ScraperMode currentTab={currentTab} isDarkMode={isDarkMode} />
    </div>
  );
}
