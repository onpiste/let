// Scraper Mode Service
// Service for communicating with content script to extract table data
// Based on xlab's popup-refactored.js implementation

import {
  gatewayService,
  llmProviderStore,
  type ModelConfig,
  modelConfigurationService,
  UseCaseEnum,
} from "@onpiste/storage";
import OpenAI from "openai";
import * as XLSX from "xlsx";
import { createChatModel } from "./directLLMService";

// Ensure OpenAI is used as a value (not just a type) to satisfy linter
const _openaiTypeCheck: typeof OpenAI = OpenAI;
void _openaiTypeCheck;

export interface TableInfo {
  tableId: number;
  tableSelector: string;
  goodClasses: string[];
  href: string;
  hostname: string;
}

export interface TableData {
  data: string[][];
  fields: string[];
  tableSelector: string;
  goodClasses: string[];
}

export interface ScraperError {
  error: string;
  errorId?: string;
}

const SIMILARITY_THRESHOLD = 0.85; // 85% similarity threshold for removing columns (lowered from 90% for more aggressive deduplication)

/**
 * Remove duplicate or highly similar columns from table data
 * Also removes completely empty rows
 * @param data - 2D array of table data
 * @param fields - Array of field names
 * @returns Object with deduplicated data and fields
 */
export function removeDuplicateColumns(
  data: string[][],
  fields: string[],
): { data: string[][]; fields: string[] } {
  if (data.length === 0 || fields.length === 0) {
    return { data, fields };
  }

  // First, filter out completely empty rows
  const nonEmptyData = data.filter((row) => {
    // Check if row has any non-empty cells
    return row.some((cell) => {
      const cellStr = String(cell ?? "").trim();
      return cellStr.length > 0;
    });
  });

  if (nonEmptyData.length === 0) {
    return { data: [], fields: [] };
  }

  const numRows = nonEmptyData.length;
  const numCols = fields.length;
  const columnsToKeep: number[] = [];

  // Compare all pairs of columns
  for (let i = 0; i < numCols; i++) {
    let shouldKeep = true;

    // Check if column i is completely empty
    const isColumnEmpty = nonEmptyData.every((row) => {
      const val = String(row[i] ?? "").trim();
      return val.length === 0;
    });

    if (isColumnEmpty) {
      // Skip completely empty columns
      shouldKeep = false;
    } else {
      // Check if column i is identical or similar to any already-kept column
      for (const keptColIndex of columnsToKeep) {
        let identicalCount = 0;
        let totalComparisons = 0;

        // Compare values row by row (case-insensitive, trimmed)
        for (let row = 0; row < numRows; row++) {
          const val1 = String(nonEmptyData[row]?.[i] ?? "")
            .trim()
            .toLowerCase();
          const val2 = String(nonEmptyData[row]?.[keptColIndex] ?? "")
            .trim()
            .toLowerCase();
          totalComparisons++;
          if (val1 === val2) {
            identicalCount++;
          }
        }

        // Calculate similarity ratio
        const similarity = totalComparisons > 0 ? identicalCount / totalComparisons : 0;

        // If completely identical (100%) or highly similar, don't keep this column
        if (similarity >= SIMILARITY_THRESHOLD) {
          shouldKeep = false;
          break;
        }
      }
    }

    if (shouldKeep) {
      columnsToKeep.push(i);
    }
  }

  // If no columns to remove, return filtered data
  if (columnsToKeep.length === numCols) {
    return { data: nonEmptyData, fields };
  }

  // Build new fields and data with only kept columns
  const newFields = columnsToKeep.map((index) => fields[index] ?? `Column ${index + 1}`);
  const newData = nonEmptyData.map((row) => columnsToKeep.map((index) => row[index] ?? ""));

  return { data: newData, fields: newFields };
}

/**
 * Ensure scraper script is injected into the page
 * This must be called before any other scraper operations
 */
async function ensureScriptInjected(tabId: number): Promise<void> {
  const tab = await chrome.tabs.get(tabId).catch(() => null);

  // Check if tab is in a valid state for script injection
  if (!tab) {
    throw new Error(`Tab ${tabId} not found`);
  }

  if (tab.discarded) {
    throw new Error(`Tab ${tabId} is discarded and cannot have scripts injected`);
  }

  if (!tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("chrome-extension://")) {
    throw new Error(`Cannot inject script into tab ${tabId}: invalid URL ${tab.url}`);
  }
  return new Promise((resolve, reject) => {
    // Try to send a test message first to check if script is already injected
    chrome.tabs.sendMessage(tabId, { action: "ping" }, (response) => {
      // If we get a response, script is already injected
      if (!chrome.runtime.lastError && response) {
        setTimeout(resolve, 50);
        return;
      }

      // Script not injected, inject it via background script using port connection
      const port = chrome.runtime.connect({ name: "side-panel-connection" });
      const timeout = setTimeout(() => {
        port.disconnect();
        console.error("[ensureScriptInjected] Timeout waiting for script injection");
        reject(new Error("Timeout waiting for script injection"));
      }, 10000);

      const messageHandler = async (msg: any) => {
        if (msg.type === "success" || msg.type === "error") {
          clearTimeout(timeout);
          port.disconnect();
          if (msg.type === "error") {
            console.error("[ensureScriptInjected] Injection failed:", msg.error);
            reject(new Error(msg.error || "Failed to inject script"));
          } else {
            // Wait a bit before first ping to give script time to initialize
            await new Promise((r) => setTimeout(r, 500));

            // Verify script is ready by pinging it with retries
            const maxPingRetries = 10; // Increased from 5 to 10
            const pingDelay = 500; // Increased from 300ms to 500ms between ping attempts

            for (let i = 0; i < maxPingRetries; i++) {
              const pingSuccess = await new Promise<boolean>((pingResolve) => {
                chrome.tabs.sendMessage(tabId, { action: "ping" }, (response) => {
                  if (!chrome.runtime.lastError && response) {
                    pingResolve(true);
                  } else {
                    pingResolve(false);
                  }
                });
              });

              if (pingSuccess) {
                resolve();
                return;
              }

              // Wait before next attempt (except on last iteration)
              if (i < maxPingRetries - 1) {
                await new Promise((r) => setTimeout(r, pingDelay));
              }
            }

            // If all pings failed, try one more injection attempt before giving up
            // Wait a bit and try injecting again
            await new Promise((r) => setTimeout(r, 1000));

            try {
              const retryPort = chrome.runtime.connect({ name: "side-panel-connection" });
              const retryTimeout = setTimeout(() => {
                retryPort.disconnect();
                reject(
                  new Error(
                    `Script injection retry timeout. The content script may not be responding.`,
                  ),
                );
              }, 10000);

              const retryHandler = async (msg: any) => {
                if (msg.type === "success" || msg.type === "error") {
                  clearTimeout(retryTimeout);
                  retryPort.disconnect();

                  if (msg.type === "error") {
                    reject(
                      new Error(`Script injection retry failed: ${msg.error || "Unknown error"}`),
                    );
                    return;
                  }

                  // Wait and try ping again with multiple attempts
                  await new Promise((r) => setTimeout(r, 1000));

                  // Try ping multiple times after retry injection
                  let finalPingSuccess = false;
                  for (let pingAttempt = 0; pingAttempt < 5; pingAttempt++) {
                    await new Promise((r) => setTimeout(r, 500));

                    finalPingSuccess = await new Promise<boolean>((pingResolve) => {
                      chrome.tabs.sendMessage(tabId, { action: "ping" }, (response) => {
                        pingResolve(!chrome.runtime.lastError && !!response);
                      });
                    });

                    if (finalPingSuccess) {
                      break;
                    }
                  }

                  if (finalPingSuccess) {
                    resolve();
                  } else {
                    // Try one more thing: check if script file actually executed by checking for a global function
                    try {
                      const checkResults = await chrome.scripting.executeScript({
                        target: { tabId },
                        func: () => {
                          return {
                            scriptLoaded:
                              typeof (window as any).__scraperScriptLoaded !== "undefined" &&
                              (window as any).__scraperScriptLoaded === true,
                            findTablesOnPage:
                              typeof (window as any).findTablesOnPage === "function",
                            loadTime: (window as any).__scraperScriptLoadTime || null,
                            documentReadyState: document.readyState,
                            windowLocation: window.location.href,
                          };
                        },
                      });

                      const checkResult = checkResults[0]?.result;
                      const scriptExecuted = checkResult?.scriptLoaded === true;

                      if (scriptExecuted) {
                        // Script executed but message listener not working - might be a timing issue
                        // Wait a bit more and try one final ping
                        await new Promise((r) => setTimeout(r, 2000));
                        const lastPing = await new Promise<boolean>((pingResolve) => {
                          chrome.tabs.sendMessage(tabId, { action: "ping" }, (response) => {
                            pingResolve(!chrome.runtime.lastError && !!response);
                          });
                        });

                        if (lastPing) {
                          resolve();
                          return;
                        }
                      }
                    } catch {
                      // Ignore check errors
                    }

                    reject(
                      new Error(
                        `Script injection retry succeeded but script is still not ready. The content script may not be responding. Please try refreshing the page.`,
                      ),
                    );
                  }
                }
              };

              retryPort.onMessage.addListener(retryHandler);
              retryPort.postMessage({
                type: "inject_scraper_script",
                tabId,
              });
            } catch (retryError) {
              reject(
                new Error(
                  `Script injection succeeded but script is not ready after ${maxPingRetries} ping attempts and retry failed: ${retryError instanceof Error ? retryError.message : "Unknown error"}`,
                ),
              );
            }
          }
        }
      };

      port.onMessage.addListener(messageHandler);
      port.postMessage({
        type: "inject_scraper_script",
        tabId,
      });
    });
  });
}

/**
 * Find tables on the current page
 */
export async function findTables(tabId: number): Promise<TableInfo> {
  // Ensure script is injected first
  await ensureScriptInjected(tabId);

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { action: "findTables" }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response);
    });
  });
}

/**
 * Get next table (switch to next detected table)
 */
export async function nextTable(tabId: number): Promise<TableInfo> {
  await ensureScriptInjected(tabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { action: "nextTable" }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response);
    });
  });
}

/**
 * Extract table data from the current page
 * @param tabId - Tab ID to extract data from
 * @param skipVisitedCheck - If true, skip visited check (for initial load)
 */
export async function extractTableData(
  tabId: number,
  skipVisitedCheck: boolean = false,
): Promise<TableData> {
  await ensureScriptInjected(tabId);

  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { action: "getTableData", skipVisitedCheck }, (response) => {
      // Check for runtime errors first (connection/script issues)
      if (chrome.runtime.lastError) {
        const errorMsg = chrome.runtime.lastError.message;
        console.error("[extractTableData] Runtime error:", errorMsg);
        reject(new Error(`Failed to communicate with content script: ${errorMsg}`));
        return;
      }

      // Check if we got a response at all
      if (!response) {
        console.error("[extractTableData] No response received");
        reject(new Error("No response received from content script"));
        return;
      }

      // Check for errors in the response
      if (response?.error) {
        console.error("[extractTableData] Content script error:", response.error);
        reject(new Error(response.error));
        return;
      }

      // Validate response structure
      if (!response.data || !response.fields) {
        console.error("[extractTableData] Invalid response structure:", response);
        reject(new Error("Invalid response from content script: missing data or fields"));
        return;
      }

      // Remove duplicate/similar columns at the data source
      const { data: deduplicatedData, fields: deduplicatedFields } = removeDuplicateColumns(
        response.data,
        response.fields,
      );

      resolve({
        ...response,
        data: deduplicatedData,
        fields: deduplicatedFields,
      });
    });
  });
}

/**
 * Start next button detection mode (wait for user to click next button)
 */
export async function markNextButton(tabId: number): Promise<{ selector: string }> {
  await ensureScriptInjected(tabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { action: "getNextButton" }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve(response);
    });
  });
}

/**
 * Click next page button and wait for page to load
 * This uses intelligent page load detection in the content script
 */
export async function clickNextPage(
  tabId: number,
  selector: string,
  options?: {
    minWaitMs?: number;
    maxWaitMs?: number;
    networkQuietMs?: number;
  },
): Promise<void> {
  const tabBefore = await chrome.tabs.get(tabId).catch(() => null);
  const initialUrl = tabBefore?.url;
  await ensureScriptInjected(tabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(
      tabId,
      {
        action: "clickNextAndWait",
        selector,
        waitOptions: options || {
          minWaitMs: 1000,
          maxWaitMs: 20000,
          networkQuietMs: 500,
        },
      },
      async (response) => {
        if (chrome.runtime.lastError) {
          const errorMsg = chrome.runtime.lastError.message || "";

          // Handle bfcache error: page navigated and old page entered bfcache
          // The navigation likely succeeded, but the message channel was closed
          if (
            errorMsg.includes("back/forward cache") ||
            errorMsg.includes("message channel is closed")
          ) {
            // Wait for navigation to complete and page to stabilize
            const maxWaitTime = options?.maxWaitMs || 20000;
            const startTime = Date.now();

            const waitForNavigation = async (): Promise<void> => {
              while (Date.now() - startTime < maxWaitTime) {
                try {
                  const tab = await chrome.tabs.get(tabId);

                  // Check if URL changed (navigation occurred)
                  if (tab.url && tab.url !== initialUrl) {
                    // Wait for page to be complete
                    if (tab.status === "complete") {
                      // Re-inject script on new page
                      await ensureScriptInjected(tabId);
                      // Wait a bit more for page stability
                      await new Promise((r) => setTimeout(r, options?.minWaitMs || 1000));
                      resolve();
                      return;
                    }
                  }

                  // Wait a bit before checking again
                  await new Promise((r) => setTimeout(r, 200));
                } catch {
                  // Tab might not exist or be accessible yet
                  await new Promise((r) => setTimeout(r, 200));
                }
              }

              // Timeout: navigation might not have occurred or took too long
              // Still try to re-inject and resolve (navigation might have happened)
              try {
                await ensureScriptInjected(tabId);
                resolve();
              } catch {
                reject(new Error(`Navigation timeout after bfcache error: ${errorMsg}`));
              }
            };

            waitForNavigation().catch((err) => {
              reject(err);
            });
            return;
          }

          // Other errors: reject normally
          reject(new Error(errorMsg));
          return;
        }
        if (response?.error) {
          reject(new Error(response.error));
          return;
        }
        resolve();
      },
    );
  });
}

/**
 * Scroll to load more content (infinite scroll) and wait for page to stabilize
 * This uses intelligent page load detection in the content script
 */
export async function scrollToLoadMore(
  tabId: number,
  selector: string,
  options?: {
    minWaitMs?: number;
    maxWaitMs?: number;
    networkQuietMs?: number;
  },
): Promise<void> {
  await ensureScriptInjected(tabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(
      tabId,
      {
        action: "scrollDownAndWait",
        selector,
        waitOptions: options || {
          minWaitMs: 1000,
          maxWaitMs: 20000,
          networkQuietMs: 500,
        },
      },
      (response) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (response?.error) {
          reject(new Error(response.error));
          return;
        }
        resolve();
      },
    );
  });
}

/**
 * Mark next button using existing selector
 */
export async function markNextButtonWithSelector(tabId: number, selector: string): Promise<void> {
  await ensureScriptInjected(tabId);
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { action: "markNextButton", selector }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      if (response?.error) {
        reject(new Error(response.error));
        return;
      }
      resolve();
    });
  });
}

/**
 * Get LLM instance and model config for scraper operations
 * Uses Navigator model configuration
 */
async function getScraperLLM(): Promise<{ client: OpenAI; modelConfig: ModelConfig } | null> {
  try {
    // Use ModelConfigurationService to ensure Navigator model is configured
    const extractorModel = await modelConfigurationService.ensureNavigatorModel();

    if (!extractorModel) {
      return null;
    }

    const providers = await llmProviderStore.getAllProviders();
    let providerConfig = providers[extractorModel.provider];
    if (!providerConfig) {
      console.error(`Provider ${extractorModel.provider} not found for scraper model`);
      return null;
    }

    // Use GatewayService to prepare provider for Gateway usage (e.g., OpenRouter)
    providerConfig = await gatewayService.prepareProviderForGateway(providerConfig);

    const client = await createChatModel(providerConfig, extractorModel, UseCaseEnum.Scraper);
    return { client, modelConfig: extractorModel };
  } catch (error) {
    console.error("Failed to create scraper LLM:", error);
    return null;
  }
}

/**
 * Generate semantic headers using AI
 * @returns Object with reordered headers and column order indices
 */
export async function generateSemanticHeaders(
  fields: string[],
  data: string[][],
  intent?: string,
): Promise<{ headers: string[]; columnOrder: number[] }> {
  try {
    const llmData = await getScraperLLM();
    if (!llmData) {
      console.warn("No LLM configured for scraper, using original headers");
      return {
        headers: fields,
        columnOrder: Array.from({ length: fields.length }, (_, i) => i),
      };
    }

    const { client, modelConfig } = llmData;

    // Prepare sample data for analysis (first 5 rows)
    const sampleData = data.slice(0, 5);

    const systemPrompt = `You are an expert at analyzing tabular data and generating clear, semantic column headers.
Your task is to:
1. Analyze the column data and generate descriptive, human-readable headers
2. Reorder columns to put the most important/relevant columns first
3. Return a JSON object with "headers" (array of new header names) and "columnOrder" (array of indices for reordering)

Rules:
- Keep headers concise but descriptive
- Use proper capitalization (Title Case)
- Remove technical prefixes/suffixes unless necessary
- Prioritize columns that are most likely to be important to users
- The columnOrder array should contain indices (0-based) indicating the new order
${intent ? `\nUser Intent: ${intent}` : ""}`;

    const userPrompt = `Original headers: ${JSON.stringify(fields)}

Sample data (first 5 rows):
${JSON.stringify(sampleData, null, 2)}

Generate semantic headers and optimal column order. Respond with only a JSON object in this format:
{
  "headers": ["Header 1", "Header 2", ...],
  "columnOrder": [0, 2, 1, ...]
}`;

    const response = await client.chat.completions.create({
      model: modelConfig.modelName,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: (modelConfig.parameters?.temperature ?? 0.1) as number,
      top_p: (modelConfig.parameters?.topP ?? 0.1) as number,
    });

    const content = response.choices[0]?.message?.content || "";

    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error("Failed to parse LLM response");
    }

    const result = JSON.parse(jsonMatch[0]);

    // Validate response
    if (!Array.isArray(result.headers) || !Array.isArray(result.columnOrder)) {
      throw new Error("Invalid response format from LLM");
    }

    // Ensure arrays have correct length
    if (result.headers.length !== fields.length || result.columnOrder.length !== fields.length) {
      console.warn("LLM returned incorrect array lengths, using original order");
      return {
        headers: fields,
        columnOrder: Array.from({ length: fields.length }, (_, i) => i),
      };
    }

    return {
      headers: result.headers,
      columnOrder: result.columnOrder,
    };
  } catch (error) {
    console.error("Failed to generate semantic headers:", error);
    // Fallback to original fields
    return {
      headers: fields,
      columnOrder: Array.from({ length: fields.length }, (_, i) => i),
    };
  }
}

/**
 * Identify useless columns using AI
 * @returns Map of field names to deletion suggestions with reasons and confidence scores
 */
export async function identifyUselessColumns(
  fields: string[],
  data: string[][],
  intent?: string,
): Promise<Record<string, { reason: string; confidence: number }>> {
  try {
    const llmData = await getScraperLLM();
    if (!llmData) {
      console.warn("No LLM configured for scraper, returning empty useless columns");
      return {};
    }

    const { client, modelConfig } = llmData;

    const systemPrompt = `You are an expert at analyzing tabular data to identify useless or redundant columns.
Your task is to identify columns that should be removed because they:
1. Contain mostly empty/null values
2. Are completely redundant (duplicates)
3. Contain only constant values (no variation)
4. Are likely not useful based on the user's intent
5. Are technical metadata that users typically don't need

For each useless column, provide:
- reason: Clear explanation of why it should be removed
- confidence: Score from 0-1 (1 = definitely useless, 0.5 = maybe useless)

Return a JSON object mapping field names to {reason, confidence}.
Only suggest removal if confidence > 0.7.
${intent ? `\nUser Intent: ${intent}` : ""}`;

    const userPrompt = `Fields: ${JSON.stringify(fields)}

Sample data (first 10 rows):
${JSON.stringify(data.slice(0, 10), null, 2)}

Identify useless columns. Respond with only a JSON object in this format:
{
  "Column Name 1": {
    "reason": "This column contains only empty values",
    "confidence": 0.95
  },
  "Column Name 2": {
    "reason": "This column is a duplicate of Column Name 3",
    "confidence": 0.85
  }
}

Return an empty object {} if no columns should be removed.`;

    const response = await client.chat.completions.create({
      model: modelConfig.modelName,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: (modelConfig.parameters?.temperature ?? 0.1) as number,
      top_p: (modelConfig.parameters?.topP ?? 0.1) as number,
    });

    const content = response.choices[0]?.message?.content || "";

    // Extract JSON from response (handle markdown code blocks)
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.warn("Failed to parse LLM response for useless columns");
      return {};
    }

    const result = JSON.parse(jsonMatch[0]);

    // Validate and filter results
    const uselessColumns: Record<string, { reason: string; confidence: number }> = {};

    for (const [field, suggestion] of Object.entries(result)) {
      if (
        typeof suggestion === "object" &&
        suggestion !== null &&
        "reason" in suggestion &&
        "confidence" in suggestion &&
        typeof suggestion.reason === "string" &&
        typeof suggestion.confidence === "number" &&
        suggestion.confidence > 0.7
      ) {
        uselessColumns[field] = {
          reason: suggestion.reason,
          confidence: suggestion.confidence,
        };
      }
    }

    return uselessColumns;
  } catch (error) {
    console.error("Failed to identify useless columns:", error);
    return {};
  }
}

/**
 * Generate CSV content from table data
 * Based on xlab's CSV generation but simplified
 */
export function generateCSV(data: TableData): string {
  // Escape CSV field
  const escapeCSV = (field: string): string => {
    const str = String(field || "");
    // Check if field contains comma, quote, or newline
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
      // Escape quotes by doubling them, then wrap in quotes
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  // Process data to handle array cells
  const processedData = {
    fields: data.fields,
    data: data.data.map((row) =>
      row.map((cell) => {
        // If cell is array, join it
        if (Array.isArray(cell)) {
          return cell.join(", ");
        }
        return String(cell || "");
      }),
    ),
  };

  // Build CSV rows
  const csvRows = [
    // Header row
    processedData.fields.map(escapeCSV).join(","),
    // Data rows
    ...processedData.data.map((row) => row.map(escapeCSV).join(",")),
  ];

  return csvRows.join("\n");
}

/**
 * Generate XLSX workbook from table data using SheetJS (xlsx) library
 * Returns a proper XLSX file buffer
 */
function generateXLSXWorkbook(data: TableData): XLSX.WorkBook {
  // Prepare data: headers + data rows (convert all cells to strings)
  const allRows = [data.fields, ...data.data.map((row) => row.map((cell) => String(cell || "")))];

  // Convert array of arrays to worksheet
  const worksheet = XLSX.utils.aoa_to_sheet(allRows);

  // Create workbook and append worksheet
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Data");

  return workbook;
}

/**
 * Download CSV file
 */
export function downloadCSV(data: TableData, filename: string): void {
  const csv = generateCSV(data);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.csv`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Download XLSX file using SheetJS library
 * Generates a proper XLSX file that Excel can open
 */
export function downloadXLSX(data: TableData, filename: string): void {
  // Generate workbook using SheetJS
  const workbook = generateXLSXWorkbook(data);

  // Write workbook to array buffer (Uint8Array)
  const arrayBuffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" });

  // Create blob from array buffer
  const blob = new Blob([arrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  // Create download link and trigger download
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.setAttribute("href", url);
  link.setAttribute("download", `${filename}.xlsx`);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Copy table data to clipboard as tab-separated values
 */
export async function copyToClipboard(data: TableData): Promise<void> {
  const csv = generateCSV(data);
  // Replace commas with tabs for TSV
  const tsv = csv.replace(/,/g, "\t");
  await navigator.clipboard.writeText(tsv);
}
