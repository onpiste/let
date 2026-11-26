import { downloadCsv } from "./csv";
import { TablePreview } from "./TablePreview";
import { useScraper } from "./use-scraper";

function tableLabel(table: {
  index: number;
  rows: number;
  columns: number;
  label: string;
}) {
  const size = `${table.rows}×${table.columns}`;
  return `#${table.index + 1} · ${size}${table.label ? ` — ${table.label}` : ""}`;
}

export function ScraperPanel() {
  const scraper = useScraper();
  const next = scraper.pagination?.kind === "next";
  const scroll = scraper.pagination?.kind === "scroll";

  return (
    <section className="card">
      <div className="card-head">
        <h2>Scraper</h2>
        <button
          type="button"
          onClick={() => void scraper.find()}
          disabled={scraper.busy}
        >
          {scraper.busy ? "Reading…" : "Find tables"}
        </button>
      </div>

      {scraper.error ? <p className="error">{scraper.error}</p> : null}

      {scraper.tables.length > 0 ? (
        <div className="scraper-controls">
          <select
            value={scraper.tableIndex ?? 0}
            onChange={(event) =>
              scraper.chooseTable(Number(event.target.value))
            }
            disabled={scraper.busy}
          >
            {scraper.tables.map((table) => (
              <option key={table.index} value={table.index}>
                {tableLabel(table)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="small"
            onClick={() => scraper.refresh()}
            disabled={scraper.busy}
          >
            Refresh
          </button>
        </div>
      ) : null}

      {scraper.rows.length > 0 ? (
        <>
          <div className="stats">
            <span>{scraper.rows.length} rows</span>
            <span>
              {scraper.pages} {scraper.pages === 1 ? "page" : "pages"}
            </span>
            <span>{scraper.tables.length} tables</span>
          </div>
          <TablePreview fields={scraper.fields} rows={scraper.rows} />
          <div className="actions">
            {next ? (
              <button
                type="button"
                onClick={() => scraper.nextPage()}
                disabled={scraper.busy}
              >
                {scraper.busy ? "Loading…" : "Next page"}
              </button>
            ) : null}
            {scroll ? (
              <button
                type="button"
                onClick={() => scraper.loadMore()}
                disabled={scraper.busy}
              >
                {scraper.busy ? "Loading…" : "Load more"}
              </button>
            ) : null}
            <button
              type="button"
              className="small"
              onClick={() => downloadCsv(scraper.fields, scraper.rows)}
            >
              Download CSV
            </button>
          </div>
          {!next && !scroll ? (
            <p className="muted">No next page found. This is all of it.</p>
          ) : null}
        </>
      ) : (
        <p className="muted">
          Finds tables on the page, picks the largest, and remembers the pages
          you add.
        </p>
      )}
    </section>
  );
}
