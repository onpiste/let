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
export const RESET_BY_DEPLOY_MESSAGE =
  "Cot was updated while answering, so this reply was cut short. " +
  "Please send your message again.";
