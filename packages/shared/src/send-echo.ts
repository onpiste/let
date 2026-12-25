/** What was last sent from the message box, and when (ms). */
export interface SentText {
  text: string;
  at: number;
}

/** Dictation settles its last words up to a few seconds after a send. */
const ECHO_WINDOW_MS = 3000;

/** Letters and digits only: dictation revises punctuation and capitals. */
function spoken(text: string): string[] {
  return Array.from(text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
}

/**
 * Whether the keyboard, not the user, wrote `next` into the box. System
 * dictation still running when a message is sent writes its whole transcript
 * back into the emptied box. Typing starts from one character, so only text
 * landing at once in an empty box and repeating the sent message counts.
 * Mirrored by `SendEcho.swift`.
 */
export function isSendEcho(
  sent: SentText | null,
  previous: string,
  next: string,
  now: number
): boolean {
  if (!sent || previous !== "" || now - sent.at > ECHO_WINDOW_MS) return false;
  const before = spoken(sent.text);
  const after = spoken(next);
  if (before.length < 2) return false;
  const differs = before.findIndex((c, i) => c !== after[i]);
  // The last words may be revised, so most of the message is enough.
  return differs === -1 || differs >= before.length * 0.8;
}
