import { useEffect, useRef } from "react";

import { Archive, Pencil, Trash } from "../components/icons";

/**
 * Rename, Archive (or Unarchive) and Delete for one chat, opened from its "⋯" button. Fixed to the
 * viewport so the scrolling list can't clip it, and flipped above the button
 * near the bottom. The web stand-in for the row's swipe actions in
 * `HistoryView.swift`.
 */
export function HistoryRowMenu({
  anchor,
  archived,
  onRename,
  onArchive,
  onDelete,
  onClose
}: {
  /** The button that opened the menu; pressing it again closes it. */
  anchor: HTMLElement;
  /** The chat is archived: offer Unarchive instead. */
  archived: boolean;
  onRename: () => void;
  onArchive: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Capture runs before the drawer's own Escape listener, so Escape closes
    // the menu and leaves the drawer open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onClose();
    };
    const onPointer = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof Node)) return;
      if (!ref.current?.contains(target) && !anchor.contains(target)) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer, true);
    ref.current?.querySelector("button")?.focus();
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, [anchor, onClose]);

  const rect = anchor.getBoundingClientRect();
  const below = rect.bottom + 136 < window.innerHeight;
  const style = {
    right: window.innerWidth - rect.right,
    ...(below
      ? { top: rect.bottom + 4 }
      : { bottom: window.innerHeight - rect.top + 4 })
  };

  return (
    <div
      ref={ref}
      className={below ? "history-menu" : "history-menu above"}
      role="menu"
      style={style}
    >
      <button role="menuitem" onClick={onRename}>
        <Pencil /> Rename
      </button>
      <button role="menuitem" onClick={onArchive}>
        <Archive /> {archived ? "Unarchive" : "Archive"}
      </button>
      <button role="menuitem" className="danger" onClick={onDelete}>
        <Trash /> Delete
      </button>
    </div>
  );
}
