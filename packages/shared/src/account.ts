import type { ChatSummary } from "./chats";
import type { FeedFollows } from "./feed";
import type { MemoryItem } from "./memory";
import type { PublicSettings } from "./settings";
import type { Skill } from "./skills";

/** One conversation in an export: its history entry and every message. */
export type ExportedChat = Pick<ChatSummary, "id" | "title" | "tasks"> & {
  updatedAt: string | null;
  pinned: boolean;
  archived: boolean;
  /** The AI SDK `UIMessage`s, as stored. */
  messages: unknown[];
};

/**
 * Everything the account holds, as served at `ACCOUNT_EXPORT_PATH`. API
 * keys are left out, as everywhere a client can read settings.
 */
export type AccountExport = {
  format: "runlet-export";
  version: 1;
  exportedAt: string;
  owner: { email: string; name: string } | null;
  settings: PublicSettings;
  memories: MemoryItem[];
  skills: Skill[];
  /** What the feed follows, and the guidance for it. */
  feed: FeedFollows & { guidance: string };
  chats: ExportedChat[];
};

/** The download's file name: `runlet-export-2026-12-11.json`. */
export function exportFileName(date: Date) {
  return `runlet-export-${date.toISOString().slice(0, 10)}.json`;
}

/** The Markdown download of every chat: `runlet-chats-2026-12-11.md`. */
export function chatsExportFileName(date: Date) {
  return `runlet-chats-${date.toISOString().slice(0, 10)}.md`;
}
