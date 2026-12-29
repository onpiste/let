/**
 * What the assistant did behind its replies: its thinking and routine tool
 * calls. The chat leaves them out and the panel behind the assistant's
 * avatar lists them, one entry a reply. Pure, so web and iOS
 * (`Activity.swift`) split a reply the same way.
 */

import { ARTIFACT_TOOL } from "./artifacts";
import { ASK_USER_TOOL } from "./ask-user";
import { BROWSER_SCREENSHOT_TOOL } from "./browser-link";
import { INLINE_FILE } from "./chats";
import { messageCreatedAt } from "./timestamps";

type Part = {
  type: string;
  text?: string;
  state?: string;
  toolName?: string;
  filename?: string;
};
type MessageLike<P extends Part> = {
  id: string;
  role: string;
  parts: P[];
  metadata?: unknown;
};

function toolName(part: Part): string | null {
  if (part.type === "dynamic-tool") return part.toolName ?? "tool";
  return part.type.startsWith("tool-") ? part.type.slice(5) : null;
}

/**
 * Where a part of a reply shows: in the chat (the answer, and whatever the
 * user has to see or act on), in the activity panel, or nowhere (null).
 */
export function partPlace(part: Part): "chat" | "activity" | null {
  if (part.type === "text") return part.text?.trim() ? "chat" : null;
  if (part.type === "reasoning") return part.text?.trim() ? "activity" : null;
  const name = toolName(part);
  if (name === null) return null;
  // Waiting for a yes or no.
  if (part.state === "approval-requested") return "chat";
  switch (name) {
    case ASK_USER_TOOL:
    case "sendEmail":
      return "chat";
    case ARTIFACT_TOOL:
      return part.state === "output-error" ? "activity" : "chat";
    case BROWSER_SCREENSHOT_TOOL:
      return part.state === "output-available" ? "chat" : "activity";
    default:
      return "activity";
  }
}

/**
 * Whether the chat shows this part of a reply. A finished reply that would
 * show nothing at all (stopped before its answer) shows its activity after
 * all, rather than leave a blank turn.
 */
export function shownInChat(parts: Part[], settled: boolean) {
  const places = parts.map(partPlace);
  const blank = !places.includes("chat");
  return places.map(
    (place) => place === "chat" || (settled && blank && place !== null)
  );
}

/**
 * Whether a running reply is busy out of sight, so the chat shows the typing
 * dots: nothing said yet, thinking, or a tool at work.
 */
export function workingUnseen(parts: Part[]) {
  const visible = parts.filter((part) => partPlace(part) !== null);
  const last = visible.at(-1);
  if (!last || partPlace(last) === "activity") return true;
  return last.type !== "text" && (last.state ?? "").startsWith("output-");
}

/** The calls of the latest reply that wait for a yes or no. */
export function pendingApprovals<P extends Part>(
  messages: MessageLike<P>[]
): P[] {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return [];
  return last.parts.filter((part) => part.state === "approval-requested");
}

/** One reply's activity. */
export type ActivityEntry<P extends Part> = {
  /** The reply's message id. */
  id: string;
  /** What it was working on: the message it answers. */
  title: string;
  /** When the reply was sent, ISO; "" if unknown (as `groupChats` reads it). */
  updatedAt: string;
  steps: P[];
};

function userTitle(parts: Part[]) {
  const names = parts.flatMap((p) =>
    p.type === "file" ? [p.filename ?? "file"] : []
  );
  const text = parts
    .map((p) => (p.type === "text" ? (p.text ?? "") : ""))
    .join("")
    .replace(INLINE_FILE, (_, name: string) => {
      names.push(name);
      return "";
    })
    .trim();
  return text.split("\n")[0]?.trim() || names.join(", ");
}

/** The replies that did something behind the scenes, newest first. */
export function activityEntries<P extends Part>(
  messages: MessageLike<P>[]
): ActivityEntry<P>[] {
  const entries: ActivityEntry<P>[] = [];
  let title = "";
  for (const message of messages) {
    if (message.role === "user") {
      title = userTitle(message.parts);
      continue;
    }
    const steps = message.parts.filter((p) => partPlace(p) === "activity");
    if (steps.length === 0) continue;
    const at = messageCreatedAt(message);
    entries.unshift({
      id: message.id,
      title: title || "Background work",
      updatedAt: at === undefined ? "" : new Date(at).toISOString(),
      steps
    });
  }
  return entries;
}
