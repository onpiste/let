/**
 * Added to the prompt of a page question (pageAskOf in @cot/shared): the
 * browser extension sent the pages' text with the message, and this turn
 * has no tools.
 */
const PAGE_ASK_HINT = `The latest message asks about the web page(s) attached to it as files; the user has them open in their browser. Answer from that text in this one reply, with no tools. Base your answer only on the pages, and say so if they don't cover the question. Use markdown and keep it concise.`;

/** The reply language: the user's choice, else that of their question. */
export function pageAskHint(language: string | null) {
  return language
    ? `${PAGE_ASK_HINT} Write the whole reply in ${language}, whatever language the page or the question is in.`
    : `${PAGE_ASK_HINT} Reply in the language the user writes in unless they ask for another.`;
}
