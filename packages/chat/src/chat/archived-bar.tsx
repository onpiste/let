/**
 * Shown in the composer's place while the open chat is archived, as in
 * ChatGPT: it reads like any chat, and Unarchive makes it writable again.
 * Mirrors `ArchivedBar.swift`.
 */
export function ArchivedBar({ onUnarchive }: { onUnarchive: () => void }) {
  return (
    <div className="composer-wrap">
      <div className="archived-bar">
        <span>This conversation is archived. To continue, unarchive it.</span>
        <button type="button" onClick={onUnarchive}>
          Unarchive
        </button>
      </div>
    </div>
  );
}
