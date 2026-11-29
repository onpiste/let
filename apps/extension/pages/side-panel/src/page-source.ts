import type { OutgoingMessage } from "@cot/chat/lib/host";
import {
  AUTO_SUMMARY_PROMPT,
  type GeneralCustomCommand,
  generalSettingsStore,
  SUPPORTED_LANGUAGES
} from "@cot/extension-storage";
import {
  expandSnippet,
  pageAskMetadata,
  pagePart,
  type PageSource
} from "@cot/shared";

/** Less text than this is a page with nothing to read (onpiste's check). */
const MIN_PAGE_CHARS = 50;

/** A tab's text, read by the service worker (background/page-content.ts). */
async function readTab(tabId: number): Promise<PageSource> {
  // Trust boundary: the service worker's GET_PAGE_CONTENT response.
  const res = (await chrome.runtime.sendMessage({
    type: "GET_PAGE_CONTENT",
    tabId
  })) as { page?: PageSource; error?: string } | undefined;
  if (!res?.page) {
    throw new Error(
      `Can't read this tab (${res?.error ?? "no response"}). Browser pages such as chrome:// can't be read.`
    );
  }
  if (res.page.content.trim().length < MIN_PAGE_CHARS) {
    throw new Error(`"${res.page.title}" has no text to read.`);
  }
  return res.page;
}

/** The tab the user is looking at in the panel's window. */
export async function activeTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) throw new Error("No tab is open.");
  return tab;
}

/**
 * A page question for Cot (pageAskOf in @cot/shared): the pages' text,
 * then the user's own parts (attachments and the question).
 */
export async function pageMessage(
  tabIds: number[],
  parts: OutgoingMessage["parts"]
): Promise<OutgoingMessage> {
  const [pages, language] = await Promise.all([
    Promise.all(tabIds.map(readTab)),
    replyLanguage()
  ]);
  return {
    parts: [...pages.map(pagePart), ...parts],
    metadata: pageAskMetadata(pages, language)
  };
}

/** The language chosen on the options page, by name; none for "auto". */
async function replyLanguage() {
  const { defaultOutputLanguage } = await generalSettingsStore.getSettings();
  return SUPPORTED_LANGUAGES.find((l) => l.code === defaultOutputLanguage)
    ?.name;
}

/** The summary prompt: the user's own or the default, plus the site's. */
export async function summaryPrompt(url: string | undefined) {
  const settings = await generalSettingsStore.getSettings();
  const base = settings.customSummaryPrompt.trim() || AUTO_SUMMARY_PROMPT;
  const site = url ? await generalSettingsStore.getDomainPrompt(url) : null;
  return site ? `${base}\n\nFor this site:\n${site}` : base;
}

/** The enabled snippets (options page → Snippets). */
export async function enabledSnippets() {
  const settings = await generalSettingsStore.getSettings();
  return settings.customCommands.filter((c) => c.enabled && c.prompt.trim());
}

function bare(command: string) {
  return command.replace(/^@/, "").toLowerCase();
}

/**
 * `@command rest` as the snippet's filled-in prompt, or null when the text
 * doesn't start with an enabled snippet's command.
 */
export function expandTyped(
  text: string,
  snippets: GeneralCustomCommand[],
  tab: chrome.tabs.Tab
) {
  const match = /^@(\S+)\s*([\s\S]*)$/.exec(text.trim());
  if (!match?.[1]) return null;
  const name = match[1].toLowerCase();
  const snippet = snippets.find((s) => bare(s.command) === name);
  if (!snippet) return null;
  const input = match[2]?.trim() ?? "";
  const prompt = expandSnippet(snippet.prompt, {
    pageTitle: tab.title ?? "",
    pageUrl: tab.url ?? "",
    userInput: input
  });
  // A template without {{userInput}} still gets what the user added.
  return input && !snippet.prompt.includes("{{userInput}}")
    ? `${prompt}\n\n${input}`
    : prompt;
}
