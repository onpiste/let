import type { UIMessage } from "ai";

import { ASSISTANT, chatMarkdown, chatSocketPath } from "@cot/shared";

import { cotFetch } from "./connection";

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
  const res = await cotFetch(`${path}/get-messages`);
  if (!res.ok) throw new Error(`Couldn't load the chat (${res.status}).`);
  // Trust boundary: the server's UIMessage list.
  const messages = (await res.json()) as UIMessage[];
  const text = chatMarkdown(title, messages, {
    user: "You",
    assistant: "Assistant"
  });
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/markdown;charset=utf-8" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName(title);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
