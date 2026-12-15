import { ChevronRight } from "../components/icons";

export function Thinking({
  text,
  streaming
}: {
  text: string;
  streaming: boolean;
}) {
  if (!text.trim()) return null;
  return (
    <details className="thinking" open={streaming}>
      <summary>
        {streaming ? "Thinking…" : "Thought process"}
        <ChevronRight size={12} />
      </summary>
      <div className="whitespace-pre-wrap">{text}</div>
    </details>
  );
}

export function TypingDots() {
  return (
    <div className="typing" aria-label="Assistant is typing">
      <span />
      <span />
      <span />
    </div>
  );
}
