import { chatTargetFromPath, type ServerEvent } from "@runlet/shared";

import type { Notice } from "./notice-toast";

/**
 * What a server event tells the user: a toast in the page, and a system
 * notification titled `alert` with the same text. Null for events that only
 * update something on screen. Mirrors `ChatStore+Notices.swift`.
 */
export function eventNotice(
  data: Partial<ServerEvent>
): { toast: Notice; alert: string } | null {
  // Clicking a task's or a research run's toast opens its message.
  const chat =
    "path" in data && typeof data.path === "string"
      ? (chatTargetFromPath(data.path) ?? undefined)
      : undefined;
  if (data.type === "reminder" && data.description) {
    const text = data.description;
    return {
      toast: { kind: "reminder", title: "Reminder", text, chat },
      alert: "Runlet reminder"
    };
  }
  if (data.type === "research" && data.topic) {
    const title = data.ok ? "Research ready" : "Research failed";
    return {
      toast: { kind: "research", title, text: data.topic, chat },
      alert: `Runlet: ${title.toLowerCase()}`
    };
  }
  // Spam the assistant sorted out stays in the inbox without a toast.
  if (data.type === "email" && data.subject && data.category !== "ignore") {
    const from = data.from ?? "Someone";
    const sender = data.trusted === false ? `${from} (unknown sender)` : from;
    const action = data.category === "action";
    return {
      toast: {
        kind: action ? "warning" : "email",
        title: action ? "Email needs action" : "New email",
        text: `${sender}: ${data.summary ?? data.subject}`,
        emailId: typeof data.id === "number" ? data.id : undefined
      },
      alert: action ? "Runlet: email needs action" : "Runlet: new email"
    };
  }
  return null;
}
