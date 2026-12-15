/**
 * The `askUser` tool: the assistant stops mid-turn to ask the user a question,
 * usually with a few options to pick from. The tool has no server `execute`,
 * so the turn pauses until a client sends the answer back as the tool's
 * output; then the model carries on with it. Pure logic, so the server, the
 * web chat and the iOS app (AskUserCardView.swift) agree on the shapes.
 */

export const ASK_USER_TOOL = "askUser";

export const ASK_USER_LIMITS = {
  question: 500,
  options: 6,
  label: 80,
  description: 200,
  /** The user's own free-text answer. */
  other: 1000
} as const;

export type AskUserOption = { label: string; description?: string };

export type AskUserInput = {
  question: string;
  options: AskUserOption[];
  /** The user may pick more than one option. */
  multiSelect: boolean;
};

/** What the client sends back as the tool's output. */
export type AskUserOutput = {
  /** The labels of the options picked. */
  answers: string[];
  /** A free-text answer, typed instead of or as well as the options. */
  other?: string;
};

function text(value: unknown, limit: number) {
  return typeof value === "string" ? value.trim().slice(0, limit) : "";
}

/**
 * The question from a tool part's input. The input is model output that may
 * still be streaming, so anything missing or malformed is dropped rather than
 * trusted; no question at all means nothing to ask yet.
 */
export function askUserInput(input: unknown): AskUserInput | null {
  if (typeof input !== "object" || input === null) return null;
  const record = input as Record<string, unknown>;
  const question = text(record.question, ASK_USER_LIMITS.question);
  if (!question) return null;
  const raw = Array.isArray(record.options) ? record.options : [];
  const options: AskUserOption[] = [];
  for (const item of raw) {
    if (options.length === ASK_USER_LIMITS.options) break;
    const entry =
      typeof item === "object" && item !== null
        ? (item as Record<string, unknown>)
        : {};
    const label = text(entry.label, ASK_USER_LIMITS.label);
    if (!label || options.some((o) => o.label === label)) continue;
    const description = text(entry.description, ASK_USER_LIMITS.description);
    options.push(description ? { label, description } : { label });
  }
  return { question, options, multiSelect: record.multiSelect === true };
}

/**
 * The answer a client sends: only labels the question offered, at most one
 * unless it allows several, and the free text trimmed. Null when there is
 * nothing to send.
 */
export function askUserOutput(
  question: AskUserInput,
  picked: string[],
  other: string
): AskUserOutput | null {
  const offered = picked.filter((label) =>
    question.options.some((o) => o.label === label)
  );
  const answers = question.multiSelect ? offered : offered.slice(0, 1);
  const typed = other.trim().slice(0, ASK_USER_LIMITS.other);
  if (!answers.length && !typed) return null;
  return typed ? { answers, other: typed } : { answers };
}

/** The answer as one line, for the answered card and a plain-text transcript. */
export function askUserAnswerText(output: unknown): string {
  if (typeof output !== "object" || output === null) return "";
  const record = output as Record<string, unknown>;
  const answers = Array.isArray(record.answers)
    ? record.answers.filter((a): a is string => typeof a === "string")
    : [];
  const other = typeof record.other === "string" ? record.other.trim() : "";
  return [...answers, ...(other ? [other] : [])].join(", ");
}
