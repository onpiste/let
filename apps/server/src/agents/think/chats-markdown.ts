import type { UIMessage } from "ai";

import { chatMarkdown, type ExportedChat } from "@runlet/shared";

/** An exported chat before it is serialized, its messages still typed. */
export type LoadedChat = Omit<ExportedChat, "messages"> & {
  messages: UIMessage[];
};

/**
 * Every chat as one Markdown document, newest first, for
 * `CHATS_EXPORT_PATH`. Each is written out as it arrives, so the messages
 * (attachments included) of only one chat are held at a time.
 */
export async function chatsMarkdown(chats: AsyncIterable<LoadedChat>) {
  const written: { updatedAt: string; text: string }[] = [];
  for await (const chat of chats) {
    const day = chat.updatedAt?.slice(0, 10);
    const note = [day, chat.archived && "Archived"].filter(Boolean).join(" · ");
    written.push({
      updatedAt: chat.updatedAt ?? "",
      text: chatMarkdown(
        chat.title || "Untitled chat",
        chat.messages,
        { user: "You", assistant: "Assistant" },
        note
      )
    });
  }
  if (written.length === 0) return "No chats yet.\n";
  // ISO timestamps sort as text.
  written.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
  return written.map((chat) => chat.text).join("\n---\n\n");
}
