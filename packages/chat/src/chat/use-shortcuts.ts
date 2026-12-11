import { useEffect, useRef } from "react";

/** ⌘ on a Mac, Ctrl elsewhere. */
const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iP(hone|ad)/.test(navigator.platform);

/** How a shortcut reads in a tooltip, e.g. "⌘⇧O" or "Ctrl+Shift+O". */
export function shortcutLabel(key: string, shift = false) {
  if (isMac) return `⌘${shift ? "⇧" : ""}${key}`;
  return `Ctrl+${shift ? "Shift+" : ""}${key}`;
}

/**
 * The chat page's keyboard shortcuts: ⌘⇧O a new chat, ⌘K search the
 * history, ⌘F find in this chat (Ctrl on other systems). The composer adds
 * ↑ to edit the last message. Web only: iOS has its own hardware-keyboard
 * commands (`ChatView.swift` keyboardShortcut).
 */
export function useShortcuts(actions: {
  newChat: () => void;
  searchChats: () => void;
  findInChat: () => void;
}) {
  const latest = useRef(actions);
  useEffect(() => {
    latest.current = actions;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = isMac ? e.metaKey : e.ctrlKey;
      if (!mod || e.altKey || e.isComposing) return;
      const key = e.key.toLowerCase();
      const run =
        key === "o" && e.shiftKey
          ? latest.current.newChat
          : key === "k" && !e.shiftKey
            ? latest.current.searchChats
            : key === "f" && !e.shiftKey
              ? latest.current.findInChat
              : null;
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
