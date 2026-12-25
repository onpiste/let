/**
 * Pure helpers for the per-message operations of a chat (versions, export, read aloud), shared by the server and every client.
 */

import { INLINE_FILE } from "./chats";
import { PROVIDERS, type ProviderId } from "./settings";

/**
 * Where a message sits among its versions: an edit or a regenerate keeps the
 * old message as a sibling, and the chat shows one of them. `index` counts
 * from 0, oldest first.
 */
export type MessageVersion = { index: number; count: number };

/** `listVersions`: the messages shown that have other versions, by id. */
export type MessageVersions = Record<string, MessageVersion>;

/** The sibling `delta` steps from `current`, or null past either end. */
export function versionStep(
  siblings: string[],
  current: string,
  delta: number
): string | null {
  const at = siblings.indexOf(current);
  if (at < 0) return null;
  return siblings[at + delta] ?? null;
}

/** A model to run one chat on, instead of the one in Settings. */
export type ChatModel = { provider: ProviderId; model: string };

/** Callable arguments arrive untyped; null clears the chat's own model. */
export function checkChatModel(value: unknown): ChatModel | null {
  if (value === null) return null;
  if (typeof value !== "object") throw new Error("Bad model.");
  const { provider, model } = value as Record<string, unknown>;
  if (typeof provider !== "string" || !(provider in PROVIDERS)) {
    throw new Error("Unknown provider.");
  }
  if (typeof model !== "string" || !model.trim() || model.length > 200) {
    throw new Error("Bad model name.");
  }
  return { provider: provider as ProviderId, model: model.trim() };
}

type ExportPart = { type: string; text?: string; filename?: string };
type ExportMessage = { role: string; parts: ExportPart[] };

/**
 * A conversation as Markdown, for "Export": each turn under a heading,
 * attachments by name, tool calls and reasoning left out. `note` goes in
 * italics under the title.
 */
export function chatMarkdown(
  title: string,
  messages: ExportMessage[],
  names: { user: string; assistant: string },
  note?: string
): string {
  const turns = messages.flatMap((m) => {
    const lines: string[] = [];
    for (const part of m.parts) {
      if (part.type === "file") lines.push(`📎 ${part.filename ?? "file"}`);
      if (part.type !== "text" || !part.text) continue;
      const text = part.text
        .replace(INLINE_FILE, (_, name: string) => `📎 ${name}\n`)
        .trim();
      if (text) lines.push(text);
    }
    if (lines.length === 0) return [];
    const who = m.role === "user" ? names.user : names.assistant;
    return [`### ${who}\n\n${lines.join("\n\n")}`];
  });
  const blocks = [`# ${title}`, ...(note ? [`*${note}*`] : []), ...turns];
  return `${blocks.join("\n\n")}\n`;
}

/**
 * A reply as plain sentences for read-aloud: code blocks, links, images,
 * tables and Markdown marks would be spoken as symbols.
 */
export function speakableText(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*\|.*\|\s*$/gm, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/(\*\*|__|\*|_|~~)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}
