import { ChevronDown, ChevronUp, X } from "../components/icons";

/**
 * Find in this chat: a box, "2/5", previous and next, close. Enter goes to
 * the next match, Shift+Enter the previous, Escape closes. Mirrors
 * `FindBarView.swift`.
 */
export function FindBar({
  query,
  position,
  count,
  onQuery,
  onStep,
  onClose
}: {
  query: string;
  position: number;
  count: number;
  onQuery: (query: string) => void;
  onStep: (delta: number) => void;
  onClose: () => void;
}) {
  return (
    <search className="find-bar">
      <input
        type="search"
        placeholder="Find in chat"
        aria-label="Find in chat"
        // oxlint-disable-next-line jsx-a11y/no-autofocus -- opened on request
        autoFocus
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
          }
        }}
      />
      <small className="find-count" aria-live="polite">
        {query.trim() ? `${position}/${count}` : ""}
      </small>
      <button
        type="button"
        className="icon-btn"
        aria-label="Previous match"
        disabled={count === 0}
        onClick={() => onStep(-1)}
      >
        <ChevronUp />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Next match"
        disabled={count === 0}
        onClick={() => onStep(1)}
      >
        <ChevronDown />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-label="Close find"
        onClick={onClose}
      >
        <X />
      </button>
    </search>
  );
}
