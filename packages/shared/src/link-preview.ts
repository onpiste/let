/**
 * Link previews: a card (title, description, picture, site) under a chat
 * message for each link it holds. Clients GET
 * `LINK_PREVIEW_ROUTE?url=<link>` and get a `LinkPreview`, or 204 when the
 * page has nothing worth showing.
 */
export const LINK_PREVIEW_ROUTE = "/chat/link-preview";

/** What the Worker found on a page. `image` and `icon` are https URLs. */
export type LinkPreview = {
  url: string;
  title: string;
  description?: string;
  image?: string;
  siteName?: string;
  icon?: string;
};

/** Cards under one message, at most. */
export const MAX_LINK_PREVIEWS = 3;

/** A bare or Markdown link; it ends at whitespace, quotes or brackets. */
const LINK = /https?:\/\/[^\s<>"'`()[\]{}]+/gi;

/** Sentence punctuation that follows a link rather than ending it. */
const TRAILING = /[.,;:!?*_~]+$/;

/** The distinct http(s) links in a message's text, in order. */
export function messageLinks(text: string) {
  const links: string[] = [];
  for (const match of text.match(LINK) ?? []) {
    const link = match.replace(TRAILING, "");
    // A site, not `localhost` or a bare word (no URL global here).
    const host = /^https?:\/\/(?:[^@/?#]*@)?([^/?#:]+)/i.exec(link)?.[1];
    if (!host?.includes(".")) continue;
    if (!links.includes(link)) links.push(link);
  }
  return links;
}

/**
 * The links of a message that get a card (LinkPreview.swift
 * `previewLinks`). A user's first few links all do. A reply that cites
 * more than a few is a list of sources, not a link being shared, and its
 * cards would bury the answer, so it gets none.
 */
export function previewLinks(text: string, role: "user" | "assistant") {
  const links = messageLinks(text);
  if (role === "assistant" && links.length > MAX_LINK_PREVIEWS) return [];
  return links.slice(0, MAX_LINK_PREVIEWS);
}
