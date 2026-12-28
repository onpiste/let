/**
 * Page questions: a client next to a web page (the browser extension's side
 * panel) sends the page's text with the user's question or summary prompt,
 * and Runlet answers from that text in one reply, with no tools. This is the
 * extension's old "Ask mode"; the agent and its browser tools are for
 * everything else.
 */

/** One page's text, as the client read it. */
export type PageSource = {
  title: string;
  url: string;
  content: string;
};

/** The most of one page that goes into a message, about 12k tokens. */
export const PAGE_CHAR_LIMIT = 48_000;

/** Longest page title shown on the message's file chip. */
const PAGE_NAME_LENGTH = 80;

function chipName(page: PageSource) {
  const name = (page.title || page.url).replace(/["\s]+/g, " ").trim();
  return name.length > PAGE_NAME_LENGTH
    ? `${name.slice(0, PAGE_NAME_LENGTH - 1)}…`
    : name || "Page";
}

/**
 * The page as an inline text file (INLINE_FILE), which every model reads
 * and the chat shows as a chip named after the page. Text that would close
 * the file early is broken up.
 */
export function pagePart(page: PageSource): { type: "text"; text: string } {
  const clipped =
    page.content.length > PAGE_CHAR_LIMIT
      ? `${page.content.slice(0, PAGE_CHAR_LIMIT)}\n\n[The rest of the page was cut off.]`
      : page.content;
  const body = clipped.replace(/<\/file>/gi, "</ file>");
  return {
    type: "text",
    text: `<file name="${chipName(page)}">\nURL: ${page.url}\n\n${body}\n</file>\n`
  };
}

/** Message metadata that makes the turn a page question. */
export function pageAskMetadata(pages: PageSource[]) {
  return { pageAsk: { urls: pages.map((p) => p.url) } };
}

type MessageLike = { role: string; metadata?: unknown };

/**
 * The pages the latest user message asks about, or null when the latest
 * turn is an ordinary one. Metadata comes from the client: check it.
 */
export function pageAskOf(messages: MessageLike[]): string[] | null {
  let latest: MessageLike | undefined;
  for (const message of messages) {
    if (message.role === "user") latest = message;
  }
  const ask = (latest?.metadata as { pageAsk?: { urls?: unknown } } | undefined)
    ?.pageAsk;
  if (!ask || !Array.isArray(ask.urls)) return null;
  return ask.urls.filter((u): u is string => typeof u === "string");
}

/** What a snippet's prompt template can refer to. */
export type SnippetContext = {
  pageTitle: string;
  pageUrl: string;
  /** What the user typed after the snippet's command. */
  userInput: string;
};

/**
 * A snippet's prompt with its {{variables}} filled in. The page's text
 * travels as an attached file, so {{pageContent}} points at it instead of
 * pasting it into the question.
 */
export function expandSnippet(template: string, ctx: SnippetContext) {
  return template
    .replace(/\{\{pageContent\}\}/g, "(the attached page)")
    .replace(/\{\{pageTitle\}\}/g, ctx.pageTitle)
    .replace(/\{\{pageUrl\}\}/g, ctx.pageUrl)
    .replace(/\{\{userInput\}\}/g, ctx.userInput)
    .trim();
}
