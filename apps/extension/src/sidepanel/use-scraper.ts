import { useCallback, useRef, useState } from "react";

import type {
  BrowserPagination,
  BrowserTableOption,
  ScrapeTable
} from "@cot/shared";

import { request } from "./rpc";

/**
 * The onpiste ScraperMode loop, reduced to what the side panel needs:
 * pick a table, accumulate pages, and keep the row count honest.
 */
export function useScraper() {
  const [tables, setTables] = useState<BrowserTableOption[]>([]);
  const [tableIndex, setTableIndex] = useState<number | null>(null);
  const [fields, setFields] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [pages, setPages] = useState(0);
  const [pagination, setPagination] = useState<BrowserPagination | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busyRef = useRef(false);

  const run = useCallback(async (task: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (caught) {
      setError(String(caught));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const scrape = useCallback(async (index: number, reset: boolean) => {
    const table = await request<ScrapeTable>({
      type: "cot.scrape",
      tableIndex: index
    });
    const next = await request<BrowserPagination>({
      type: "cot.pagination"
    }).catch(() => ({ kind: "none" as const }));
    setTableIndex(index);
    setPagination(next);
    setFields((current) =>
      reset || current.length === 0 ? table.fields : current
    );
    setRows((current) => {
      if (reset) return table.rows;
      const seen = new Set(current.map((row) => JSON.stringify(row)));
      const merged = [...current];
      for (const row of table.rows) {
        const key = JSON.stringify(row);
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(row);
        }
      }
      return merged;
    });
    setPages((current) => (reset ? 1 : current + 1));
  }, []);

  const find = useCallback(
    () =>
      run(async () => {
        const found = await request<BrowserTableOption[]>({
          type: "cot.tables"
        });
        setTables(found);
        if (found.length === 0) {
          setFields([]);
          setRows([]);
          setPages(0);
          setPagination(null);
          throw new Error("No tables found on this page.");
        }
        const first = found[0];
        if (!first) throw new Error("No tables found on this page.");
        let best = first;
        for (const table of found) {
          if (table.rows * table.columns > best.rows * best.columns)
            best = table;
        }
        await scrape(best.index, true);
      }),
    [run, scrape]
  );

  const chooseTable = useCallback(
    (index: number) => {
      setFields([]);
      setRows([]);
      setPages(0);
      void run(() => scrape(index, true));
    },
    [run, scrape]
  );

  const refresh = useCallback(() => {
    if (tableIndex === null) return;
    void run(() => scrape(tableIndex, true));
  }, [run, scrape, tableIndex]);

  const nextPage = useCallback(() => {
    if (tableIndex === null) return;
    void run(async () => {
      await request({ type: "cot.nextPage" });
      await scrape(tableIndex, false);
    });
  }, [run, scrape, tableIndex]);

  const loadMore = useCallback(() => {
    if (tableIndex === null) return;
    void run(async () => {
      await request({ type: "cot.loadMore" });
      await scrape(tableIndex, false);
    });
  }, [run, scrape, tableIndex]);

  return {
    tables,
    tableIndex,
    fields,
    rows,
    pages,
    pagination,
    busy,
    error,
    find,
    chooseTable,
    refresh,
    nextPage,
    loadMore
  };
}
