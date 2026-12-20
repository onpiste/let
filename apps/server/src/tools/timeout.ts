/**
 * Whether an error is `AbortSignal.timeout` firing, which rejects with a
 * DOMException named TimeoutError, so a slow command can be told apart from
 * a broken container.
 */
export function isTimeout(error: unknown) {
  return error instanceof Error && error.name === "TimeoutError";
}
