import { useState } from "react";

import type { PageText } from "@cot/shared";

import { Markdown } from "./Markdown";

export function SummaryCard({
  page,
  summary
}: {
  page: PageText;
  summary: string;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="result">
      <div className="result-head">
        <div className="result-title">
          <strong>{page.title || "Untitled page"}</strong>
          <a href={page.url} target="_blank" rel="noreferrer">
            {page.url}
          </a>
        </div>
        <button type="button" className="small" onClick={() => void copy()}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <Markdown content={summary} />
    </article>
  );
}
