import { injectScraperScripts } from "../browser/dom/service";

/** Enough rows to answer from; Runlet can ask for the next table instead. */
const MAX_ROWS = 200;

type Reply = { error?: string } & Record<string, unknown>;

async function send(tabId: number, message: Record<string, unknown>) {
  // Trust boundary: public/scraper-inject.js answers these actions.
  const reply = (await chrome.tabs.sendMessage(tabId, message)) as
    | Reply
    | undefined;
  if (!reply) throw new Error("The page didn't answer the scraper.");
  if (reply.error) throw new Error(reply.error);
  return reply;
}

async function ensureScraper(tabId: number) {
  try {
    await send(tabId, { action: "ping" });
  } catch {
    await injectScraperScripts(tabId);
  }
}

/**
 * The table scraper (public/scraper-inject.js) as one call: find the main
 * table or repeated list on the page (or the next one), then return its
 * columns and rows.
 */
export async function extractTable(tabId: number, next: boolean) {
  await ensureScraper(tabId);
  await send(tabId, { action: next ? "nextTable" : "findTables" });
  const table = await send(tabId, {
    action: "getTableData",
    skipVisitedCheck: true
  });
  const fields = Array.isArray(table.fields) ? table.fields : [];
  const rows = Array.isArray(table.data) ? table.data : [];
  return {
    columns: fields,
    rows: rows.slice(0, MAX_ROWS),
    totalRows: rows.length
  };
}
