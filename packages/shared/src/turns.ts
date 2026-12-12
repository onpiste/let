/**
 * What a client can ask of one reply beyond sending a message: a model for
 * just this answer ("Regenerate with…"), and carrying on a reply the model
 * cut off at its length limit. The model choice travels in the chat
 * request's body; the cut-off flag in the reply's metadata.
 */

import { checkChatModel, type ChatModel } from "./messages";

/** The chat request body fields a turn reads. */
export type TurnRequest = {
  /** Answer with this model this once, instead of the chat's own. */
  model?: ChatModel;
  /** Set by `continueReply` on the turn that carries a reply on. */
  continueReply?: boolean;
};

/**
 * The turn options in a request body, checked: bodies come from the
 * client. A bad model is dropped rather than failing the turn.
 */
export function turnRequestOf(body: unknown): {
  model: ChatModel | null;
  continueReply: boolean;
} {
  if (typeof body !== "object" || body === null) {
    return { model: null, continueReply: false };
  }
  const request = body as TurnRequest;
  const continueReply = request.continueReply === true;
  try {
    return { model: checkChatModel(request.model ?? null), continueReply };
  } catch {
    return { model: null, continueReply };
  }
}

/** Set in a reply's metadata when the model stopped at its length limit. */
export function replyTruncated(message: { metadata?: unknown }): boolean {
  const meta = message.metadata;
  return (
    typeof meta === "object" &&
    meta !== null &&
    (meta as { truncated?: unknown }).truncated === true
  );
}

/** What the model is told when asked to carry on a cut-off reply. */
export const CONTINUE_HINT =
  "Your previous reply was cut off by the length limit. Continue it exactly where it stopped: don't repeat what you already wrote, don't greet or summarise, and pick up mid-sentence (or mid-code-block) if that is where it ended.";
