/**
 * The history drawer's header while selecting: how many are picked, then
 * Archive (or Unarchive in the archive), Delete and Done. Mirrors the
 * edit-mode toolbar in `HistoryView.swift`.
 */
export function HistorySelectBar({
  count,
  archive,
  onArchive,
  onDelete,
  onCancel
}: {
  count: number;
  /** Selecting in the archive: the action puts chats back. */
  archive: boolean;
  onArchive: () => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="history-head">
      <strong>{count === 0 ? "Select chats" : `${count} selected`}</strong>
      <button className="link-btn" disabled={count === 0} onClick={onArchive}>
        {archive ? "Unarchive" : "Archive"}
      </button>
      <button
        className="link-btn danger"
        disabled={count === 0}
        onClick={onDelete}
      >
        Delete
      </button>
      <button className="link-btn" onClick={onCancel}>
        Done
      </button>
    </div>
  );
}
