import { t } from "@onpiste/i18n";
import { NotionService, notionSettingsStore } from "@onpiste/storage";

import { Copy, Play, RefreshCw, Search, Square, Target, X, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BsFiletypeCsv } from "react-icons/bs";
import { PiMicrosoftExcelLogo } from "react-icons/pi";
import { RiNotionFill } from "react-icons/ri";
import {
  clickNextPage,
  copyToClipboard,
  downloadCSV,
  downloadXLSX,
  extractTableData,
  findTables,
  generateSemanticHeaders,
  identifyUselessColumns,
  markNextButton,
  nextTable,
  removeDuplicateColumns,
  scrollToLoadMore,
  type TableData,
  type TableInfo,
} from "../services/scraperModeService";
import type { TabReference } from "../types/tab";

interface ScraperModeProps {
  currentTab: TabReference | undefined;
  isDarkMode?: boolean;
}

interface SuggestedDeletedField {
  reason: string;
  confidence: number;
}

interface ScraperState {
  tableInfo: TableInfo | null;
  tableData: TableData | null;
  allData: string[][]; // Accumulated data from all pages
  fields: string[];
  originalFields: string[]; // Keep original field names before AI processing
  pagesScraped: number;
  isScraping: boolean;
  isLoading: boolean;
  nextButtonSelector: string | null;
  infiniteScroll: boolean;
  startTime: number | null;
  suggestedDeletedFields: Record<string, SuggestedDeletedField>;
  appliedDeletedFields: Set<string>;
  isGeneratingHeaders: boolean;
  isAnalyzingColumns: boolean;
  suggestionsBannerDismissed: boolean;
}

const PREVIEW_ROW_LIMIT = 2000; // Show first 50 rows in preview

// Helper to check if string is a valid URL
const isValidUrl = (str: string): boolean => {
  if (!str || typeof str !== "string") {
    return false;
  }
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

export function ScraperMode({ currentTab, isDarkMode = false }: ScraperModeProps) {
  const [state, setState] = useState<ScraperState>({
    tableInfo: null,
    tableData: null,
    allData: [],
    fields: [],
    originalFields: [],
    pagesScraped: 0,
    isScraping: false,
    isLoading: true,
    nextButtonSelector: null,
    infiniteScroll: false,
    startTime: null,
    suggestedDeletedFields: {},
    appliedDeletedFields: new Set(),
    isGeneratingHeaders: false,
    isAnalyzingColumns: false,
    suggestionsBannerDismissed: false,
  });

  const [error, setError] = useState<string | null>(null);
  const scrapingRef = useRef(false);
  const [notionSyncStatus, setNotionSyncStatus] = useState<
    "idle" | "syncing" | "success" | "error"
  >("idle");
  const [notionEnabled, setNotionEnabled] = useState(false);

  // Check if Notion is configured
  useEffect(() => {
    notionSettingsStore.isConfigured().then(setNotionEnabled);
  }, []);

  // Auto-find tables when component mounts or tab changes
  useEffect(() => {
    if (!currentTab?.id) {
      return;
    }

    let cancelled = false;

    const loadTables = async () => {
      setState((prev) => ({ ...prev, isLoading: true }));
      setError(null);
      try {
        const tableInfo = await findTables(currentTab.id!);
        if (cancelled) {
          return;
        }
        setState((prev) => ({
          ...prev,
          tableInfo,
          isLoading: false,
          fields: [],
          originalFields: [],
          allData: [],
          pagesScraped: 0,
          suggestedDeletedFields: {},
          appliedDeletedFields: new Set(),
          suggestionsBannerDismissed: false,
        }));

        // Auto-extract first page data
        await extractFirstPage(tableInfo);
      } catch (error) {
        if (cancelled) {
          return;
        }
        setState((prev) => ({ ...prev, isLoading: false }));
        setError(error instanceof Error ? error.message : "Failed to find tables");
      }
    };

    loadTables();

    // Cleanup function to prevent state updates after unmount
    return () => {
      cancelled = true;
    };
  }, [currentTab?.id]);

  // Extract first page data
  const extractFirstPage = async (tableInfo: TableInfo) => {
    if (!currentTab?.id) {
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true }));
    setError(null);
    try {
      // Clear visited state before initial load to ensure clean start
      try {
        await chrome.tabs.sendMessage(currentTab.id, { action: "clearVisited" });
      } catch (err) {
        // Ignore errors - script might not support this action yet
        console.warn("Failed to clear visited state:", err);
      }

      // Extract first page with skipVisitedCheck=true to avoid marking initial load as visited
      const tableData = await extractTableData(currentTab.id, true);
      // Apply additional deduplication and empty row removal to ensure data quality
      const { data: cleanedData, fields: cleanedFields } = removeDuplicateColumns(
        tableData.data,
        tableData.fields,
      );

      // Store original fields before AI processing
      setState((prev) => ({
        ...prev,
        tableData: {
          ...tableData,
          data: cleanedData,
          fields: cleanedFields,
        },
        allData: cleanedData,
        fields: cleanedFields,
        originalFields: cleanedFields,
        pagesScraped: 1,
        isLoading: false,
        startTime: Date.now(),
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isGeneratingHeaders: false,
        isAnalyzingColumns: false,
      }));
      setError(error instanceof Error ? error.message : "Failed to extract table data");
    }
  };

  // Try another table
  const handleNextTable = async () => {
    if (!currentTab?.id || !state.tableInfo) {
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true }));
    setError(null);
    try {
      const tableInfo = await nextTable(currentTab.id);
      setState((prev) => ({
        ...prev,
        tableInfo,
        isLoading: false,
        fields: [],
        originalFields: [],
        allData: [],
        pagesScraped: 0,
        suggestedDeletedFields: {},
        appliedDeletedFields: new Set(),
        suggestionsBannerDismissed: false,
      }));
      await extractFirstPage(tableInfo);
    } catch (error) {
      setState((prev) => ({ ...prev, isLoading: false }));
      setError(error instanceof Error ? error.message : "Failed to switch table");
    }
  };

  // Mark next button
  const handleMarkNextButton = async () => {
    if (!currentTab?.id) {
      return;
    }

    setState((prev) => ({ ...prev, isLoading: true }));
    setError(null);
    try {
      const result = await markNextButton(currentTab.id);
      setState((prev) => ({
        ...prev,
        nextButtonSelector: result.selector,
        isLoading: false,
      }));
    } catch (error) {
      setState((prev) => ({ ...prev, isLoading: false }));
      setError(error instanceof Error ? error.message : "Failed to mark next button");
    }
  };

  // Start scraping multiple pages
  const handleStartScraping = async () => {
    if (!currentTab?.id || !state.tableInfo) {
      return;
    }

    // Clear visited state when starting a new scraping session
    // This allows scraping the current page again if needed
    try {
      await chrome.tabs.sendMessage(currentTab.id, { action: "clearVisited" });
    } catch (err) {
      // Ignore errors - script might not support this action yet
      console.warn("Failed to clear visited state:", err);
    }

    scrapingRef.current = true;
    setError(null);
    setState((prev) => ({
      ...prev,
      isScraping: true,
      startTime: prev.startTime || Date.now(),
    }));

    const scrapeNextPage = async (): Promise<void> => {
      if (!scrapingRef.current || !currentTab?.id || !state.tableInfo) {
        return;
      }

      try {
        // First, try to load new content
        if (state.infiniteScroll) {
          // Infinite scroll mode with intelligent page load detection
          await scrollToLoadMore(currentTab.id, state.tableInfo.tableSelector, {
            minWaitMs: 1000, // Wait at least 1 second
            maxWaitMs: 20000, // Max 20 seconds timeout
            networkQuietMs: 500, // Consider stable after 500ms of no changes
          });
        } else {
          // Pagination mode with intelligent page load detection
          if (!state.nextButtonSelector) {
            setState((prev) => ({ ...prev, isScraping: false }));
            setError("Next button not marked. Please mark the next button first.");
            scrapingRef.current = false;
            return;
          }
          await clickNextPage(currentTab.id, state.nextButtonSelector, {
            minWaitMs: 1000, // Wait at least 1 second
            maxWaitMs: 20000, // Max 20 seconds timeout
            networkQuietMs: 500, // Consider stable after 500ms of no changes
          });
        }

        // Extract data from new page (page is now stable)
        // Data is already deduplicated at the source (extractTableData)
        let newData: { fields: string[]; data: string[][] } | null = null;
        let retryCount = 0;
        const maxRetries = state.infiniteScroll ? 3 : 2;

        while (retryCount <= maxRetries) {
          try {
            newData = await extractTableData(currentTab.id);
            break; // Success, exit retry loop
          } catch (error) {
            // If "Table not changed" error, it might mean content hasn't loaded yet
            if (error instanceof Error && error.message.includes("not changed")) {
              retryCount++;
              if (retryCount > maxRetries) {
                // Max retries reached - likely reached the end or content truly hasn't changed
                if (state.infiniteScroll) {
                  // For infinite scroll, stop gracefully
                  setState((prev) => ({ ...prev, isScraping: false }));
                  scrapingRef.current = false;
                  setError("No new content loaded after scrolling. Scraping stopped.");
                  return;
                } else {
                  // For pagination, we've likely reached the end
                  throw error;
                }
              }

              // Wait a bit longer and try loading more content
              if (state.infiniteScroll) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
                await scrollToLoadMore(currentTab.id, state.tableInfo.tableSelector, {
                  minWaitMs: 2000,
                  maxWaitMs: 30000,
                  networkQuietMs: 1000,
                });
              } else {
                // For pagination, wait and try clicking next again
                await new Promise((resolve) => setTimeout(resolve, 2000));
                await clickNextPage(currentTab.id, state.nextButtonSelector!, {
                  minWaitMs: 2000,
                  maxWaitMs: 30000,
                  networkQuietMs: 1000,
                });
              }
              // Continue to retry extraction
            } else if (
              error instanceof Error &&
              error.message.includes("No selected table found")
            ) {
              // Table not found error - wait a bit and retry (table might need time to load)
              retryCount++;
              if (retryCount > maxRetries) {
                // Max retries reached - stop scraping
                scrapingRef.current = false;
                setState((prev) => ({ ...prev, isScraping: false }));
                setError("Failed to find table after navigation. Please try again.");
                return;
              }
              // Wait a bit longer for page to fully load
              await new Promise((resolve) => setTimeout(resolve, 2000));
              // Continue to retry extraction
            } else {
              // Other errors, throw immediately
              throw error;
            }
          }
        }

        // If we couldn't extract data after all retries, stop scraping
        if (!newData) {
          scrapingRef.current = false;
          setState((prev) => ({ ...prev, isScraping: false }));
          setError("Failed to extract table data after multiple retries.");
          return;
        }

        // Merge with existing data (deduplicate rows and columns, remove empty rows)
        setState((prev) => {
          const combinedData = [...prev.allData, ...newData.data];
          // Simple deduplication by JSON string comparison (rows)
          const uniqueRows = Array.from(
            new Map(combinedData.map((row) => [JSON.stringify(row), row])).values(),
          );

          // Use the longer field list to ensure all columns are included
          const mergedFields =
            newData.fields.length > prev.fields.length ? newData.fields : prev.fields;

          // Pad rows to match merged field length if needed
          const paddedRows = uniqueRows.map((row) => {
            const padded = [...row];
            while (padded.length < mergedFields.length) {
              padded.push("");
            }
            return padded;
          });

          // Apply column deduplication and empty row removal to merged data
          const { data: cleanedData, fields: cleanedFields } = removeDuplicateColumns(
            paddedRows,
            mergedFields,
          );

          return {
            ...prev,
            allData: cleanedData,
            fields: cleanedFields,
            pagesScraped: prev.pagesScraped + 1,
            tableData: prev.tableInfo
              ? {
                  ...newData,
                  data: cleanedData,
                  fields: cleanedFields,
                  tableSelector: prev.tableInfo.tableSelector,
                  goodClasses: prev.tableInfo.goodClasses,
                }
              : null,
          };
        });

        // Continue scraping - use setTimeout to avoid blocking
        if (scrapingRef.current) {
          // Use setTimeout to allow UI to update and prevent blocking
          setTimeout(() => {
            scrapeNextPage().catch((err) => {
              console.error("Scraping error:", err);
              scrapingRef.current = false;
              setState((prev) => ({ ...prev, isScraping: false }));
              setError(err instanceof Error ? err.message : "Scraping failed");
            });
          }, 100);
        }
      } catch (error) {
        scrapingRef.current = false;
        setState((prev) => ({ ...prev, isScraping: false }));
        if (error instanceof Error && error.message.includes("not changed")) {
          // Page not changed, stop scraping
          setError("Page content not changed. Scraping stopped.");
        } else {
          setError(error instanceof Error ? error.message : "Scraping failed");
        }
      }
    };

    // Start scraping with a small delay to allow UI to update
    setTimeout(() => {
      scrapeNextPage().catch((err) => {
        console.error("Initial scraping error:", err);
        scrapingRef.current = false;
        setState((prev) => ({ ...prev, isScraping: false }));
        setError(err instanceof Error ? err.message : "Scraping failed");
      });
    }, 100);
  };

  // Stop scraping
  const handleStopScraping = () => {
    scrapingRef.current = false;
    setState((prev) => ({ ...prev, isScraping: false }));
  };

  // Delete individual column
  const handleDeleteColumn = (originalField: string) => {
    setState((prev) => ({
      ...prev,
      appliedDeletedFields: new Set([...prev.appliedDeletedFields, originalField]),
    }));
  };

  // Generate AI suggestions manually
  const handleGenerateAISuggestions = async () => {
    if (!state.allData.length || !state.originalFields.length) {
      return;
    }

    // Generate semantic headers using AI and reorder columns by importance
    setState((prev) => ({ ...prev, isGeneratingHeaders: true }));
    try {
      const { headers: semanticHeaders, columnOrder } = await generateSemanticHeaders(
        state.originalFields,
        state.allData,
      );

      // Reorder original fields and data according to AI's importance ranking
      const reorderedOriginalFields = columnOrder.map((idx: number) => state.originalFields[idx]);
      const reorderedData = state.allData.map((row) => columnOrder.map((idx: number) => row[idx]));

      setState((prev) => ({
        ...prev,
        fields: semanticHeaders, // Already in the correct order
        originalFields: reorderedOriginalFields,
        allData: reorderedData,
        isGeneratingHeaders: false,
      }));
    } catch (err) {
      console.warn("Failed to generate semantic headers:", err);
      setState((prev) => ({ ...prev, isGeneratingHeaders: false }));
    }

    // Identify useless columns using AI (use the newly ordered fields)
    setState((prev) => ({ ...prev, isAnalyzingColumns: true }));
    try {
      // Wait a bit to ensure state has updated
      await new Promise((resolve) => setTimeout(resolve, 100));
      const uselessColumns = await identifyUselessColumns(state.originalFields, state.allData);
      setState((prev) => ({
        ...prev,
        suggestedDeletedFields: uselessColumns,
        isAnalyzingColumns: false,
        suggestionsBannerDismissed: false,
      }));
    } catch (err) {
      console.warn("Failed to identify useless columns:", err);
      setState((prev) => ({ ...prev, isAnalyzingColumns: false }));
    }
  };

  // Filter data based on applied deletions for export
  const getFilteredData = () => {
    if (!state.tableData || state.allData.length === 0) {
      return { fields: [], data: [] };
    }

    // Get indices of fields to keep
    const fieldsToKeep = state.fields
      .map((field, index) => ({
        field,
        originalField: state.originalFields[index] || field,
        index,
      }))
      .filter(({ originalField }) => !state.appliedDeletedFields.has(originalField));

    const filteredFields = fieldsToKeep.map(({ field }) => field);
    const filteredData = state.allData.map((row) =>
      fieldsToKeep.map(({ index }) => row[index] || ""),
    );

    return {
      fields: filteredFields,
      data: filteredData,
    };
  };

  // Export functions
  const handleDownloadCSV = () => {
    if (!state.tableData || state.allData.length === 0) {
      return;
    }
    const hostname = state.tableInfo?.hostname || "scraped-data";
    const filtered = getFilteredData();
    downloadCSV(
      {
        ...state.tableData,
        ...filtered,
      },
      hostname,
    );
  };

  const handleDownloadXLSX = () => {
    if (!state.tableData || state.allData.length === 0) {
      return;
    }
    const hostname = state.tableInfo?.hostname || "scraped-data";
    const filtered = getFilteredData();
    downloadXLSX(
      {
        ...state.tableData,
        ...filtered,
      },
      hostname,
    );
  };

  const handleCopyAll = async () => {
    if (!state.tableData || state.allData.length === 0) {
      return;
    }
    try {
      const filtered = getFilteredData();
      await copyToClipboard({
        ...state.tableData,
        ...filtered,
      });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Failed to copy to clipboard");
    }
  };

  const handleSaveToNotion = async () => {
    if (!state.tableData || state.allData.length === 0) {
      return;
    }

    if (notionSyncStatus === "syncing") {
      return; // Prevent multiple clicks
    }

    try {
      const isConfigured = await notionSettingsStore.isConfigured();
      if (!isConfigured) {
        setError(t("scraper_notion_notConfigured"));
        return;
      }

      setNotionSyncStatus("syncing");
      setError(null);

      // Get filtered data
      const filtered = getFilteredData();

      // Convert to ScraperTableData format (array format)
      const tableDataForNotion = {
        fields: filtered.fields,
        data: filtered.data.slice(0, PREVIEW_ROW_LIMIT), // Limit to preview rows
      };

      // Get current tab URL
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      const currentTabUrl = tabs[0]?.url;

      // Sync to Notion
      const result = await NotionService.syncScraperTablePreview(
        tableDataForNotion,
        currentTabUrl,
        undefined, // sessionId - can be added later if needed
      );

      if (result.success) {
        setNotionSyncStatus("success");
        setTimeout(() => setNotionSyncStatus("idle"), 3000);
        if (result.warnings && result.warnings.length > 0) {
          setError(result.warnings.join(" "));
        }
      } else {
        setNotionSyncStatus("error");
        setError(t("scraper_notion_error", [result.error || "Unknown error"]));
        setTimeout(() => setNotionSyncStatus("idle"), 3000);
      }
    } catch (error: any) {
      console.error("Failed to save to Notion:", error);
      setNotionSyncStatus("error");
      setError(t("scraper_notion_error", [error?.message || "Unknown error"]));
      setTimeout(() => setNotionSyncStatus("idle"), 3000);
    }
  };

  // Calculate elapsed time
  const getElapsedTime = (): string => {
    if (!state.startTime) {
      return "0s";
    }
    const seconds = Math.floor((Date.now() - state.startTime) / 1000);
    if (seconds < 60) {
      return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  // Preview data (first N rows)
  const previewData = state.allData.slice(0, PREVIEW_ROW_LIMIT);

  return (
    <div className="scraper-mode bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-2">
      {/* Error State */}
      {error && (
        <div className="mb-4 p-3 bg-red-100 dark:bg-red-900 border border-red-300 dark:border-red-700 rounded">
          <div className="flex items-center justify-between">
            <span className="text-red-700 dark:text-red-300 text-sm">{error}</span>
            <div className="flex gap-2 ml-4">
              <button
                onClick={() => {
                  setError(null);
                  if (currentTab?.id) {
                    // Retry finding tables
                    findTables(currentTab.id)
                      .then((tableInfo) => {
                        setState((prev) => ({
                          ...prev,
                          tableInfo,
                          isLoading: false,
                          fields: [],
                          originalFields: [],
                          allData: [],
                          pagesScraped: 0,
                          suggestedDeletedFields: {},
                          appliedDeletedFields: new Set(),
                          suggestionsBannerDismissed: false,
                        }));
                        extractFirstPage(tableInfo);
                      })
                      .catch((err) => {
                        setError(err instanceof Error ? err.message : "Failed to find tables");
                      });
                  }
                }}
                className="px-3 py-1 text-xs font-medium text-red-700 dark:text-red-300 bg-red-200 dark:bg-red-800 hover:bg-red-300 dark:hover:bg-red-700 rounded transition-colors"
              >
                Retry
              </button>
              <button
                onClick={() => setError(null)}
                className="px-3 py-1 text-xs font-medium text-red-700 dark:text-red-300 bg-red-200 dark:bg-red-800 hover:bg-red-300 dark:hover:bg-red-700 rounded transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      {state.allData.length > 0 && (
        <div className="mb-3 px-3 py-2 bg-gray-50 dark:bg-gray-700/50 rounded-md">
          <div className="text-sm text-gray-700 dark:text-gray-300">
            Scraped <span className="font-semibold">{state.allData.length.toLocaleString()}</span>{" "}
            rows (<span className="font-semibold">{state.pagesScraped}</span>{" "}
            {state.pagesScraped === 1 ? "page" : "pages"}, {getElapsedTime()})
          </div>
        </div>
      )}

      {/* AI Suggestions Banner */}
      {Object.keys(state.suggestedDeletedFields).length > 0 &&
        state.appliedDeletedFields.size < Object.keys(state.suggestedDeletedFields).length &&
        !state.suggestionsBannerDismissed && (
          <div className="mb-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex-1">
                <p className="text-sm font-medium text-yellow-800 dark:text-yellow-200">
                  AI detected {Object.keys(state.suggestedDeletedFields).length} column(s) that may
                  be unnecessary
                </p>
                <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-1">
                  Review the marked columns below and apply suggestions if needed
                </p>
              </div>
              <div className="flex items-center gap-2 ml-4">
                <button
                  onClick={() => {
                    const suggestedFields = Object.keys(state.suggestedDeletedFields);
                    setState((prev) => ({
                      ...prev,
                      appliedDeletedFields: new Set(suggestedFields),
                    }));
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-yellow-600 hover:bg-yellow-700 rounded-md transition-colors"
                >
                  Apply AI Suggestions
                </button>
                <button
                  onClick={() => {
                    setState((prev) => ({
                      ...prev,
                      suggestionsBannerDismissed: true,
                    }));
                  }}
                  className="p-1 text-yellow-800 dark:text-yellow-200 hover:bg-yellow-200 dark:hover:bg-yellow-800/50 rounded transition-colors"
                  title="Dismiss suggestions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Loading Indicators */}
      {(state.isGeneratingHeaders || state.isAnalyzingColumns) && (
        <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
          <div className="flex items-center space-x-2 text-sm text-blue-800 dark:text-blue-200">
            {state.isGeneratingHeaders && <span>🔄 Generating semantic column headers...</span>}
            {state.isAnalyzingColumns && <span>🔄 Analyzing columns for relevance...</span>}
          </div>
        </div>
      )}

      {/* Controls */}
      {(state.tableInfo || error) && (
        <div className="mb-3 flex flex-wrap gap-1.5">
          {state.tableInfo && (
            <button
              onClick={handleNextTable}
              disabled={state.isLoading || state.isScraping}
              className="flex items-center space-x-1.5 px-2 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Try Another Table"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try Another Table</span>
            </button>
          )}
          {!state.tableInfo && error && (
            <button
              onClick={async () => {
                if (!currentTab?.id) {
                  return;
                }
                setState((prev) => ({ ...prev, isLoading: true }));
                setError(null);
                try {
                  const tableInfo = await findTables(currentTab.id);
                  setState((prev) => ({
                    ...prev,
                    tableInfo,
                    isLoading: false,
                    fields: [],
                    allData: [],
                    pagesScraped: 0,
                  }));
                  await extractFirstPage(tableInfo);
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Failed to find tables");
                  setState((prev) => ({ ...prev, isLoading: false }));
                }
              }}
              disabled={state.isLoading}
              className="flex items-center space-x-1.5 px-2 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Find Tables Again"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Find Tables Again</span>
            </button>
          )}
          {state.tableInfo && (
            <>
              <button
                onClick={handleGenerateAISuggestions}
                disabled={
                  state.isLoading ||
                  state.isScraping ||
                  state.allData.length === 0 ||
                  state.isGeneratingHeaders ||
                  state.isAnalyzingColumns
                }
                className="flex items-center space-x-1.5 px-2 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title="Generate AI Suggestions"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Generate AI Suggestions</span>
              </button>
              <button
                onClick={handleMarkNextButton}
                disabled={state.isLoading || state.isScraping || state.infiniteScroll}
                className="flex items-center space-x-1.5 px-2 py-1.5 text-xs font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 border border-gray-300 dark:border-gray-600 rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                title="Locate Next Button"
              >
                <Target className="w-3.5 h-3.5" />
                <span>Locate Next Button</span>
              </button>
              {!state.isScraping ? (
                <button
                  onClick={handleStartScraping}
                  disabled={state.isLoading || (!state.nextButtonSelector && !state.infiniteScroll)}
                  className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 border border-transparent rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Start Crawling"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Start Crawling</span>
                </button>
              ) : (
                <button
                  onClick={handleStopScraping}
                  className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 border border-transparent rounded-md transition-colors"
                  title="Stop Crawling"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>Stop Crawling</span>
                </button>
              )}
              <label className="flex items-center space-x-1.5 text-xs text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={state.infiniteScroll}
                  onChange={(e) =>
                    setState((prev) => ({
                      ...prev,
                      infiniteScroll: e.target.checked,
                    }))
                  }
                  disabled={state.isScraping}
                  className="rounded w-3.5 h-3.5 text-blue-600 focus:ring-blue-500"
                />
                <span>Infinite Scroll</span>
              </label>
            </>
          )}
        </div>
      )}

      {/* Table Preview */}
      {state.fields.length > 0 && previewData.length > 0 && (
        <div className="mb-4">
          <div className="overflow-x-auto border border-gray-200 dark:border-gray-700 rounded-lg">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-700">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider sticky left-0 bg-gray-50 dark:bg-gray-700 z-10">
                    #
                  </th>
                  {state.fields.map((field, fieldIndex) => {
                    const originalField = state.originalFields[fieldIndex] || field;
                    const isSuggested =
                      originalField in state.suggestedDeletedFields &&
                      !state.appliedDeletedFields.has(originalField);
                    const isApplied = state.appliedDeletedFields.has(originalField);
                    const suggestion = state.suggestedDeletedFields[originalField];

                    // Skip rendering deleted columns in header to match data rows
                    if (isApplied) {
                      return null;
                    }

                    return (
                      <th
                        key={`field-${field}`}
                        className={`px-4 py-3 text-left text-xs font-medium uppercase tracking-wider ${
                          isSuggested && !isApplied
                            ? "bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200"
                            : "text-gray-500 dark:text-gray-300"
                        }`}
                        title={
                          isSuggested && !isApplied && suggestion
                            ? `${suggestion.reason} (confidence: ${suggestion.confidence}%)`
                            : undefined
                        }
                      >
                        <div className="flex items-center space-x-1">
                          <span>{field}</span>
                          <div className="flex items-center space-x-1">
                            {isSuggested && !isApplied && (
                              <span
                                className="text-yellow-600 dark:text-yellow-400"
                                title="AI suggests deleting this column"
                              >
                                ⚠️
                              </span>
                            )}
                            <button
                              onClick={() => handleDeleteColumn(originalField)}
                              className="text-red-600 dark:text-red-400 hover:text-red-800 dark:hover:text-red-300 transition-colors"
                              title="Delete this column"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {previewData.map((row, rowIndex) => {
                  return (
                    <tr
                      key={`row-${row.join("-")}`}
                      className="hover:bg-gray-50 dark:hover:bg-gray-700"
                    >
                      <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400 font-medium sticky left-0 bg-white dark:bg-gray-800 z-10">
                        {rowIndex + 1}
                      </td>
                      {state.fields.map((field, fieldIndex) => {
                        const originalField = state.originalFields[fieldIndex] || field;
                        const isApplied = state.appliedDeletedFields.has(originalField);

                        // Skip rendering deleted columns
                        if (isApplied) {
                          return null;
                        }

                        return (
                          <td
                            key={`cell-${rowIndex}-${field}`}
                            className="px-4 py-3 text-sm text-gray-900 dark:text-white max-w-xs truncate"
                            title={String(row[fieldIndex])}
                          >
                            {isValidUrl(String(row[fieldIndex])) ? (
                              <a
                                href={String(row[fieldIndex])}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 dark:text-blue-400 hover:underline"
                              >
                                {String(row[fieldIndex])}
                              </a>
                            ) : (
                              String(row[fieldIndex])
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {state.allData.length > PREVIEW_ROW_LIMIT && (
            <div className="mt-2 text-sm text-gray-500 dark:text-gray-400 text-center">
              Showing first {PREVIEW_ROW_LIMIT} rows of {state.allData.length} total rows
            </div>
          )}
        </div>
      )}

      {/* Export Buttons */}
      {state.allData.length > 0 && (
        <div className="border-t border-gray-200 dark:border-gray-700 pt-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="text-xs text-gray-600 dark:text-gray-400">Download your data:</div>
            <div className="flex gap-2">
              <button
                onClick={handleDownloadCSV}
                className="p-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all duration-200"
                title="Download CSV"
              >
                <BsFiletypeCsv className="w-4 h-4" />
              </button>
              <button
                onClick={handleDownloadXLSX}
                className="p-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all duration-200"
                title="Download Excel"
              >
                <PiMicrosoftExcelLogo className="w-4 h-4" />
              </button>
              <button
                onClick={handleCopyAll}
                className="p-2 rounded-md text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all duration-200"
                title="Copy All"
              >
                <Copy className="w-4 h-4" />
              </button>
              {notionEnabled && (
                <button
                  onClick={handleSaveToNotion}
                  disabled={notionSyncStatus === "syncing"}
                  className={`p-2 rounded-md transition-all duration-200 ${
                    notionSyncStatus === "syncing"
                      ? "cursor-not-allowed opacity-50 text-gray-500 dark:text-gray-500"
                      : notionSyncStatus === "success"
                        ? "text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20"
                        : notionSyncStatus === "error"
                          ? "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                          : "text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                  }`}
                  title={
                    notionSyncStatus === "syncing"
                      ? t("scraper_notion_syncing")
                      : notionSyncStatus === "success"
                        ? t("scraper_notion_success")
                        : notionSyncStatus === "error"
                          ? t("scraper_notion_error", [""])
                          : t("scraper_notion_save")
                  }
                >
                  <RiNotionFill className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
