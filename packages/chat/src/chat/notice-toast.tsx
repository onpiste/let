import { useEffect } from "react";

import type { ChatTarget } from "@runlet/shared";

import { Clock, Mail, Search, Warning } from "../components/icons";

const VISIBLE_MS = 8000;

/** The icon for what a notice is about (`Notice.Kind` in ChatStore+Types.swift). */
const NOTICE_ICONS = {
  reminder: Clock,
  research: Search,
  email: Mail,
  warning: Warning
};

export type Notice = {
  kind: keyof typeof NOTICE_ICONS;
  title: string;
  text: string;
  /** A new email's id: clicking opens it in the inbox. */
  emailId?: number;
  /** A task's result or a research report: clicking opens that message. */
  chat?: ChatTarget;
};

/** Something went wrong: `title` says what, `text` why. */
export const warning = (title: string, text: string): Notice => ({
  kind: "warning",
  title,
  text
});

/**
 * A fired reminder, a research report or a new email. Dismisses itself;
 * a click opens what it is about (`onOpen`), or just dismisses it.
 */
export function NoticeToast({
  notice,
  onDismiss,
  onOpen
}: {
  notice: Notice;
  onDismiss: () => void;
  onOpen?: () => void;
}) {
  useEffect(() => {
    const t = setTimeout(onDismiss, VISIBLE_MS);
    return () => clearTimeout(t);
  }, [notice, onDismiss]);

  const Icon = NOTICE_ICONS[notice.kind];
  return (
    <button
      type="button"
      className="toast"
      aria-live="polite"
      onClick={onOpen ?? onDismiss}
    >
      <span className={`toast-icon ${notice.kind}`}>
        <Icon size={18} />
      </span>
      <span className="text-left">
        <span className="block text-sm font-semibold">{notice.title}</span>
        <span className="block text-sm opacity-80">{notice.text}</span>
      </span>
    </button>
  );
}
