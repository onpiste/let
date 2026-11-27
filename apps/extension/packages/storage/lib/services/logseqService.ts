import type { ChatMessage } from "../chat/types";
import { logseqSettingsStore } from "../unified/appSettings";

export interface LogseqSyncResult {
  success: boolean;
  error?: string;
}

function sanitizeError(error: unknown): string {
  if (!error) {
    return "Unknown error";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

function isValidApiUrl(apiUrl: string): boolean {
  try {
    const parsed = new URL(apiUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Call the Logseq HTTP API.
 * Logseq exposes a local HTTP server (default: http://127.0.0.1:12315/api)
 * that accepts POST requests with a JSON body: { method, args }
 * and requires an Authorization: Bearer <token> header.
 */
async function callLogseqApi(
  apiUrl: string,
  authToken: string,
  method: string,
  args: unknown[] = [],
): Promise<unknown> {
  const endpoint = `${apiUrl.replace(/\/+$/, "")}/api`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
    },
    body: JSON.stringify({ method, args }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Logseq API returned ${response.status}${text ? `: ${text}` : ""}`);
  }

  // Logseq API may return empty body for some methods
  const text = await response.text();
  if (!text) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return text;
  }

  // Logseq can return 200 with {"error":"..."} (e.g. MethodNotExist: create_journal_page)
  if (parsed != null && typeof parsed === "object" && "error" in parsed) {
    const errMsg = (parsed as { error: unknown }).error;
    throw new Error(typeof errMsg === "string" ? errMsg : String(errMsg));
  }

  return parsed;
}

function formatMessageContent(msg: ChatMessage): string {
  const role = msg.actor || "unknown";
  const content = (msg.content || "").trim();
  const maxLen = 4000;
  const truncated =
    content.length > maxLen ? `${content.substring(0, maxLen)}...(truncated)` : content;
  return `**${role}**: ${truncated}`;
}

/** Format date as "Feb 19th, 2026". */
function formatDateOrdinal(d: Date): string {
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const day = d.getDate();
  const suffix =
    day === 1 || day === 21 || day === 31
      ? "st"
      : day === 2 || day === 22
        ? "nd"
        : day === 3 || day === 23
          ? "rd"
          : "th";
  return `${months[d.getMonth()]} ${day}${suffix}, ${d.getFullYear()}`;
}

/** Tag for all Onpiste pages. */
const ONPISTE_TAG = "onpiste";

export class LogseqService {
  static async validateConnection(): Promise<{ valid: boolean; error?: string }> {
    const settings = await logseqSettingsStore.getSettings();
    if (!settings.apiUrl) {
      return { valid: false, error: "API URL is required" };
    }

    if (!isValidApiUrl(settings.apiUrl)) {
      return { valid: false, error: "API URL must be a valid http(s) URL" };
    }

    if (!settings.authToken) {
      return { valid: false, error: "Authorization token is required" };
    }

    try {
      // Use getUserConfigs as a lightweight connectivity check
      await callLogseqApi(settings.apiUrl, settings.authToken, "logseq.App.getUserConfigs");

      await logseqSettingsStore.updateSettings({ lastValidated: Date.now() });
      return { valid: true };
    } catch (error) {
      return { valid: false, error: sanitizeError(error) };
    }
  }

  static async syncMultipleMessages(
    messages: ChatMessage[],
    pageUrl?: string,
    sessionId?: string,
    pageTitle?: string,
    customNote?: string,
  ): Promise<LogseqSyncResult> {
    try {
      const settings = await logseqSettingsStore.getSettings();
      if (!settings.enabled || !settings.apiUrl || !settings.authToken) {
        return { success: false, error: "Logseq is not configured" };
      }

      if (!isValidApiUrl(settings.apiUrl)) {
        return { success: false, error: "API URL must be a valid http(s) URL" };
      }

      const validMessages = messages.filter((msg) => msg.type !== "metrics");
      if (validMessages.length === 0) {
        return { success: false, error: "No valid messages to sync" };
      }

      const { apiUrl, authToken } = settings;

      // New page using current tab's title (no Onpiste prefix; #onpiste tag links it)
      const pageName = (pageTitle || "Chat").trim();

      await callLogseqApi(apiUrl, authToken, "logseq.Editor.createPage", [
        pageName,
        {},
        { createFirstBlock: false },
      ]);

      // First block: tag + link + date
      const metaParts: string[] = [`#${ONPISTE_TAG}`];
      if (pageUrl) {
        metaParts.push(`[Source](${pageUrl})`);
      }
      metaParts.push(formatDateOrdinal(new Date()));
      await callLogseqApi(apiUrl, authToken, "logseq.Editor.appendBlockInPage", [
        pageName,
        metaParts.join(" | "),
      ]);

      // Custom note if provided
      if (customNote) {
        await callLogseqApi(apiUrl, authToken, "logseq.Editor.appendBlockInPage", [
          pageName,
          customNote,
        ]);
      }

      // Message blocks
      for (const msg of validMessages) {
        await callLogseqApi(apiUrl, authToken, "logseq.Editor.appendBlockInPage", [
          pageName,
          formatMessageContent(msg),
        ]);
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: sanitizeError(error),
      };
    }
  }
}
