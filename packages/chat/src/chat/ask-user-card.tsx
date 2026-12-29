import { useState } from "react";

import {
  ASK_USER_LIMITS,
  askUserAnswerText,
  askUserInput,
  askUserOutput,
  type AskUserOutput
} from "@cot/shared";

/**
 * The assistant's askUser question as a card: its options as buttons (one
 * tap answers a single choice; several are ticked, then sent, for a multi
 * choice) and a box for an answer of the user's own. Once answered it shows
 * the answer. Mirrors AskUserCardView.swift.
 */
export function AskUserCard({
  input,
  output,
  onAnswer
}: {
  input: unknown;
  /** The answer, once there is one. */
  output: unknown;
  /** Absent when the question can't be answered (now, or any more). */
  onAnswer?: (output: AskUserOutput) => void;
}) {
  const [picked, setPicked] = useState<string[]>([]);
  const [other, setOther] = useState("");
  const question = askUserInput(input);
  if (!question) return null;
  const answer = askUserAnswerText(output);
  const open = Boolean(onAnswer) && !answer;
  const send = (labels: string[], typed: string) => {
    const out = askUserOutput(question, labels, typed);
    if (out && onAnswer) onAnswer(out);
  };
  const choose = (label: string) => {
    if (!question.multiSelect) return send([label], "");
    setPicked((now) =>
      now.includes(label) ? now.filter((l) => l !== label) : [...now, label]
    );
  };
  const ready = picked.length > 0 || other.trim() !== "";
  return (
    <div className="ask-user">
      {/* Model output, rendered as text: never as HTML. */}
      <div className="ask-user-question">{question.question}</div>
      {answer ? (
        <div className="ask-user-answer">{answer}</div>
      ) : (
        <>
          {question.options.length > 0 && (
            <div className="ask-user-options">
              {question.options.map((o) => (
                <button
                  key={o.label}
                  type="button"
                  className={`ask-user-option ${picked.includes(o.label) ? "picked" : ""}`}
                  disabled={!open}
                  aria-pressed={
                    question.multiSelect ? picked.includes(o.label) : undefined
                  }
                  onClick={() => choose(o.label)}
                >
                  <span>{o.label}</span>
                  {o.description && (
                    <span className="muted">{o.description}</span>
                  )}
                </button>
              ))}
            </div>
          )}
          {open && (
            <form
              className="ask-user-other"
              onSubmit={(e) => {
                e.preventDefault();
                if (ready) send(picked, other);
              }}
            >
              <input
                value={other}
                maxLength={ASK_USER_LIMITS.other}
                placeholder={
                  question.options.length ? "Something else…" : "Your answer"
                }
                onChange={(e) => setOther(e.target.value)}
              />
              <button
                type="submit"
                className="primary-btn small-btn"
                disabled={!ready}
              >
                Send
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
}
