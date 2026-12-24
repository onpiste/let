import { useEffect, useRef, type ReactNode } from "react";

import { Archive, Download, Pencil, Pin, Trash } from "../components/icons";

export type RowAction = "pin" | "rename" | "archive" | "export" | "delete";

/**
 * Pin, Rename, Archive, Export and Delete for one chat (only Export for
 * the main one, which always stays), opened from its "⋯"
 * button. Fixed to the viewport so the scrolling list can't clip it, and
 * flipped above the button near the bottom. The web stand-in for the row's
 * swipe actions and context menu in `HistoryView.swift`.
 */
export function HistoryRowMenu({
  anchor,
  main,
  pinned,
  archived,
  onAction,
  onClose
}: {
  /** The button that opened the menu; pressing it again closes it. */
  anchor: HTMLElement;
  main: boolean;
  pinned: boolean;
  archived: boolean;
  onAction: (action: RowAction) => void;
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
  const below = rect.bottom + 200 < window.innerHeight;
  const style = {
    right: window.innerWidth - rect.right,
    ...(below
      ? { top: rect.bottom + 4 }
      : { bottom: window.innerHeight - rect.top + 4 })
  };

  const item = (
    action: RowAction,
    icon: ReactNode,
    label: string,
    danger = false
  ) => (
    <button
      role="menuitem"
      className={danger ? "danger" : undefined}
      onClick={() => onAction(action)}
    >
      {icon} {label}
    </button>
  );

  return (
    <div
      ref={ref}
      className={below ? "history-menu" : "history-menu above"}
      role="menu"
      style={style}
    >
      {!main && !archived && item("pin", <Pin />, pinned ? "Unpin" : "Pin")}
      {!main && item("rename", <Pencil />, "Rename")}
      {!main &&
        item("archive", <Archive />, archived ? "Unarchive" : "Archive")}
      {item("export", <Download />, "Export")}
      {!main && item("delete", <Trash />, "Delete", true)}
    </div>
  );
}
