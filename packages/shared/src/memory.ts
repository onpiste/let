/**
 * Long-term memories: short facts the assistant keeps about the user. It
 * writes them itself (the remember / forget tools); the settings page and
 * the iOS Memory screen list, edit and delete them.
 */

export type MemoryItem = {
  id: number;
  content: string;
  /** ISO timestamp of when it was remembered (or last edited). */
  createdAt: string;
};

/** Longest memory accepted from the settings page. */
export const MEMORY_LENGTH = 500;

/** A memory's text from a client, trimmed; throws when empty or too long. */
export function checkMemoryContent(content: unknown) {
  const text = typeof content === "string" ? content.trim() : "";
  if (!text || text.length > MEMORY_LENGTH) {
    throw new Error(`A memory needs 1 to ${MEMORY_LENGTH} characters.`);
  }
  return text;
}

/** A memory id from a client. */
export function checkMemoryId(id: unknown): number {
  if (typeof id !== "number" || !Number.isInteger(id) || id < 1) {
    throw new Error("Unknown memory.");
  }
  return id;
}
