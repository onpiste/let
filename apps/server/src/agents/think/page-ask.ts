/**
 * Added to the prompt of a page question (pageAskOf in @runlet/shared): the
 * browser extension sent the pages' text with the message, and this turn
 * has no tools. The reply language is the user's Runlet setting, already in
 * the prompt (agents/common/prompt.ts); a page in another language mustn't
 * pull the reply into it.
 */
export const PAGE_ASK_HINT = `The latest message asks about the web page(s) attached to it as files; the user has them open in their browser. Answer from that text in this one reply, with no tools. Base your answer only on the pages, and say so if they don't cover the question. Use markdown and keep it concise. Follow the reply-language rule above, whatever language the pages are in.`;
