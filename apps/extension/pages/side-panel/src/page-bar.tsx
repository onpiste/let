import { FileIcon, X } from "@runlet/chat/components/icons";

import { TabPicker } from "./tab-picker";
import type { PageAsk } from "./use-page-ask";

/**
 * Above the composer: Ask mode, the tabs a question is about, Summarize and
 * the user's snippets. Extension-only: web and iOS have no page beside them.
 */
export function PageBar({ ask }: { ask: PageAsk }) {
  return (
    <div className="page-bar">
      {ask.error && (
        <div className="page-bar-error" role="alert">
          {ask.error}
          <button type="button" aria-label="Dismiss" onClick={ask.clearError}>
            <X size={12} />
          </button>
        </div>
      )}
      <div className="page-bar-row">
        <button
          type="button"
          className="quick-action"
          aria-pressed={ask.askMode}
          title="Answer from the open page, in one reply, without browsing"
          onClick={() => ask.setAskMode(!ask.askMode)}
        >
          <FileIcon size={12} />
          Ask this page
        </button>
        {ask.askMode && (
          <TabPicker
            picked={ask.picked}
            onPick={(tab) => ask.setPicked([...ask.picked, tab])}
          />
        )}
        <button
          type="button"
          className="quick-action"
          disabled={ask.reading}
          onClick={() => ask.summarize()}
        >
          Summarize
        </button>
        {ask.snippets.map((s) => (
          <button
            key={s.id}
            type="button"
            className="quick-action"
            title={s.description}
            disabled={ask.reading}
            onClick={() => ask.runSnippet(s)}
          >
            {s.command}
          </button>
        ))}
        {ask.reading && <span className="page-bar-note">Reading…</span>}
      </div>
      {ask.askMode && ask.picked.length > 0 && (
        <div className="page-bar-row">
          {ask.picked.map((t) => (
            <span key={t.id} className="chip-file">
              {t.title}
              <button
                type="button"
                aria-label={`Remove ${t.title}`}
                onClick={() =>
                  ask.setPicked(ask.picked.filter((p) => p.id !== t.id))
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
