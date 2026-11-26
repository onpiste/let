import { useState } from "react";
import browser from "webextension-polyfill";

import type { PageText } from "@cot/shared";

import { request } from "./rpc";
import { ScraperPanel } from "./ScraperPanel";
import { SummaryCard } from "./SummaryCard";

type SummaryResult = { page: PageText; summary: string };

export function App() {
  const [summary, setSummary] = useState<SummaryResult | null>(null);
  const [summaryBusy, setSummaryBusy] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const summarize = async () => {
    setSummaryBusy(true);
    setSummaryError(null);
    try {
      setSummary(await request<SummaryResult>({ type: "cot.summarize" }));
    } catch (error) {
      setSummaryError(String(error));
    } finally {
      setSummaryBusy(false);
    }
  };

  return (
    <main className="panel">
      <header className="panel-header">
        <div>
          <h1>Cot Browser</h1>
          <p>Read the page you are on, or take its table.</p>
        </div>
        <button
          type="button"
          className="link"
          onClick={() => void browser.runtime.openOptionsPage()}
        >
          Settings
        </button>
      </header>

      <section className="card">
        <div className="card-head">
          <h2>Summary</h2>
          <button
            type="button"
            onClick={() => void summarize()}
            disabled={summaryBusy}
          >
            {summaryBusy ? "Reading…" : "Summarize page"}
          </button>
        </div>
        {summaryError ? <p className="error">{summaryError}</p> : null}
        {summary ? (
          <SummaryCard page={summary.page} summary={summary.summary} />
        ) : null}
        {!summary && !summaryError && !summaryBusy ? (
          <p className="muted">
            Cot reads the visible text and replies with a short summary.
          </p>
        ) : null}
      </section>

      <ScraperPanel />
    </main>
  );
}
