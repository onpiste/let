/**
 * Pure helpers and constants used by SidePanel. Kept outside the component for
 * smaller bundle, easier testing, and no re-creation on re-render.
 */

import type { Message, TaskMetrics } from "@onpiste/storage";
import type { ChainStep } from "../components/MessageList";
import type { TabReference } from "../types/tab";

/** Message content shown while task is in progress (replaced on each step). */
export const PROGRESS_MESSAGE = "Showing progress...";

export function isProgressMessage(content: string): boolean {
  return content === PROGRESS_MESSAGE;
}

/**
 * Returns a new messages array with the last progress message removed (so it can be replaced).
 */
export function filterReplaceProgressMessage(prev: Message[], progressMessage: string): Message[] {
  return prev.filter((msg, idx) => !(msg.content === progressMessage && idx === prev.length - 1));
}

/**
 * Build a TabReference from a Chrome tab, or undefined if tab is missing/invalid.
 */
export function createTabReference(tab: chrome.tabs.Tab | undefined): TabReference | undefined {
  if (!tab?.id) {
    return undefined;
  }
  return {
    id: tab.id,
    title: tab.title ?? "",
    url: tab.url ?? "",
    favIconUrl: tab.favIconUrl,
  };
}

/**
 * Parse @replay command: expects "@replay <historySessionId>". Returns null if invalid.
 */
export function parseReplayCommand(command: string): { historySessionId: string } | null {
  const parts = command.split(" ").filter((part) => part.trim() !== "");
  if (parts.length !== 2) {
    return null;
  }
  return { historySessionId: parts[1] };
}

/**
 * Attach task metrics to the last system message in the list. Returns new array.
 */
export function applyMetricsToLastSystemMessage(
  messages: Message[],
  metrics: TaskMetrics,
): Message[] {
  return messages.map((msg, idx) => {
    const isLastSystemMsg =
      idx === messages.length - 1 ||
      (msg.actor === "system" && (msg as Message & { type?: string }).type !== "metrics");
    return isLastSystemMsg && msg.actor === "system" ? { ...msg, metrics } : msg;
  });
}

// --- Command regexes for @notion, @logseq, @scraper (case-insensitive) ---

export const NOTION_CMD_REGEX = /^@notion\s*(.*)?$/i;
export const LOGSEQ_CMD_REGEX = /^@logseq\s*(.*)?$/i;
export const SCRAPER_CMD_REGEX = /^@scraper\s*(.*)?$/i;

/** Extract optional note from match (e.g. @notion my note -> "my note"). */
export function getOptionalNoteFromMatch(match: RegExpMatchArray | null): string | undefined {
  return match?.[1]?.trim() || undefined;
}

// --- Chain of thought step updaters (pure: prev + args => new steps) ---

export function addPlannerStep(prev: ChainStep[], timestamp: number): ChainStep[] {
  return [
    ...prev,
    {
      id: `planner-${timestamp}`,
      actor: "planner",
      label: "Planning next steps...",
      status: "active",
      timestamp,
    },
  ];
}

export function updateLastPlannerStep(
  prev: ChainStep[],
  update: { label?: string; description?: string; status?: ChainStep["status"] },
): ChainStep[] {
  const lastPlannerIndex = prev.findLastIndex((s) => s.actor === "planner");
  if (lastPlannerIndex < 0) {
    return prev;
  }
  const next = [...prev];
  next[lastPlannerIndex] = { ...next[lastPlannerIndex], ...update };
  return next;
}

export function addPlannerStepThinking(
  prev: ChainStep[],
  timestamp: number,
  description: string,
): ChainStep[] {
  const lastPlannerIndex = prev.findLastIndex((s) => s.actor === "planner");
  if (lastPlannerIndex >= 0) {
    const next = [...prev];
    next[lastPlannerIndex] = {
      ...next[lastPlannerIndex],
      label: "Thinking...",
      description,
      status: "active",
    };
    return next;
  }
  return [
    ...prev,
    {
      id: `planner-${timestamp}`,
      actor: "planner",
      label: "Thinking...",
      description,
      status: "active",
      timestamp,
    },
  ];
}

export function removeActivePlannerSteps(prev: ChainStep[]): ChainStep[] {
  return prev.filter((s) => !(s.actor === "planner" && s.status === "active"));
}

export function addNavigatorStep(prev: ChainStep[], timestamp: number, label: string): ChainStep[] {
  return [
    ...prev,
    {
      id: `navigator-step-${timestamp}`,
      actor: "navigator",
      label,
      status: "active",
      timestamp,
    },
  ];
}

export function updateLastNavigatorStep(
  prev: ChainStep[],
  update: { label?: string; description?: string; status?: ChainStep["status"] },
  idPrefix: string,
): ChainStep[] {
  const lastIndex = prev.findLastIndex((s) => s.actor === "navigator" && s.id.startsWith(idPrefix));
  if (lastIndex < 0) {
    return prev;
  }
  const next = [...prev];
  next[lastIndex] = { ...next[lastIndex], ...update };
  return next;
}

export function removeActiveNavigatorSteps(prev: ChainStep[]): ChainStep[] {
  return prev.filter((s) => !(s.actor === "navigator" && s.status === "active"));
}

export function addNavigatorActionStep(
  prev: ChainStep[],
  timestamp: number,
  label: string,
): ChainStep[] {
  return [
    ...prev,
    {
      id: `navigator-action-${timestamp}`,
      actor: "navigator",
      label,
      status: "active",
      timestamp,
    },
  ];
}

export function updateLastNavigatorActionStep(
  prev: ChainStep[],
  update: { label?: string; description?: string; status?: ChainStep["status"] },
): ChainStep[] {
  return updateLastNavigatorStep(prev, update, "navigator-action-");
}

export function updateLastNavigatorStepOnly(
  prev: ChainStep[],
  update: { label?: string; description?: string; status?: ChainStep["status"] },
): ChainStep[] {
  return updateLastNavigatorStep(prev, update, "navigator-step-");
}

/** Mark the last navigator action step as failed (label + "(failed)", description, status complete). */
export function markLastNavigatorActionFailed(prev: ChainStep[], description: string): ChainStep[] {
  const lastIndex = prev.findLastIndex(
    (s) => s.actor === "navigator" && s.id.startsWith("navigator-action-"),
  );
  if (lastIndex < 0) {
    return prev;
  }
  const next = [...prev];
  const cur = next[lastIndex];
  next[lastIndex] = {
    ...cur,
    label: `${cur.label} (failed)`,
    description,
    status: "complete",
  };
  return next;
}
