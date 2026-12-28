import type { UIMessage } from "ai";

import { ASSISTANT, chatMarkdown, chatSocketPath } from "@runlet/shared";

import { runletFetch } from "./connection";
import { downloadText } from "./download";

/** A file name from a title: no characters file systems refuse. */
function fileName(title: string) {
  const base = title.replace(/[\\/:*?"<>|\n\r]+/g, " ").trim() || "Chat";
  return `${base.slice(0, 60)}.md`;
}

/**
 * Downloads a conversation as Markdown. Its messages come from the chat's
 * own `get-messages` route, so any chat in the list can be exported, not
 * only the open one. Mirrors `ChatExport.swift`.
 */
export async function exportChat(chatId: string, title: string) {
  const path = `/${ASSISTANT.basePath}/${chatSocketPath(chatId)}`;
  const res = await runletFetch(`${path}/get-messages`);
  if (!res.ok) throw new Error(`Couldn't load the chat (${res.status}).`);
  // Trust boundary: the server's UIMessage list.
  const messages = (await res.json()) as UIMessage[];
  const text = chatMarkdown(title, messages, {
    user: "You",
    assistant: "Assistant"
  });
  downloadText(text, fileName(title), "text/markdown;charset=utf-8");
}
