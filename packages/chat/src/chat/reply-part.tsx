import type { UIMessage } from "ai";

import type { AskUserOutput } from "@cot/shared";

import { Thinking } from "./thinking";
import { ToolChip } from "./tool-chip";

/**
 * A part of a reply other than its text: thinking or a tool call, in the
 * chat or in the activity panel.
 */
export function ReplyPart({
  part,
  streaming,
  labels,
  onApproval,
  onAnswer
}: {
  part: UIMessage["parts"][number];
  /** The reply is still arriving. */
  streaming: boolean;
  labels: Record<string, string>;
  onApproval: (id: string, approved: boolean) => void;
  onAnswer?: (toolCallId: string, output: AskUserOutput) => void;
}) {
  if (part.type === "reasoning") {
    return (
      <Thinking
        text={part.text}
        streaming={streaming && part.state !== "done"}
      />
    );
  }
  return (
    <ToolChip
      part={part}
      labels={labels}
      onApproval={onApproval}
      onAnswer={onAnswer}
    />
  );
}
