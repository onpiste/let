import { log } from "../../log/logger";
import { OUT_OF_CAPACITY_MESSAGE, outOfCapacity } from "./model-fallback";

/**
 * A turn cut off by a deploy: workerd resets every Durable Object running
 * the old code, and Think's recovery reports the interrupted stream with
 * this message. Every deploy can do it, so it is expected, not a bug.
 */
const CODE_UPDATE_RESET = "Durable Object reset because its code was updated";

export function resetByDeploy(error: unknown) {
  return error instanceof Error && error.message.includes(CODE_UPDATE_RESET);
}

/** What the user reads instead of the runtime's message. */
const RESET_BY_DEPLOY_MESSAGE =
  "Runlet was updated while answering, so this reply was cut short. " +
  "Please send your message again.";

/**
 * Logs a failed turn and gives the error the user reads. Every model being
 * busy, or a deploy resetting the chat, is expected now and then and not
 * ours to fix: a warning, not an error issue, and a reply they can act on.
 */
export function turnFailure(error: unknown, chatId: string): unknown {
  const chatLog = log.with({ chatId });
  if (outOfCapacity(error)) {
    chatLog.warn("chat", "Models out of capacity", { error: String(error) });
    return new Error(OUT_OF_CAPACITY_MESSAGE);
  }
  if (resetByDeploy(error)) {
    chatLog.warn("chat", "Turn cut off by deploy", { error: String(error) });
    return new Error(RESET_BY_DEPLOY_MESSAGE);
  }
  chatLog.error("chat", "Turn failed", error);
  return error;
}
