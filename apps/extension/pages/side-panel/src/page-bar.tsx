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
            ×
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
          <PageIcon />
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
                ×
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** A page with a folded corner, in the chat's icon style (16px, 1.5 stroke). */
function PageIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <path d="M14 3v5h5M9 13h6M9 17h4" />
    </svg>
  );
}
