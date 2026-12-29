import type { UIMessage } from "ai";
import { useEffect } from "react";

import { pendingApprovals, workingUnseen } from "@cot/shared";

/** What the avatar shows of the open chat. */
export type Work = { busy: boolean; approvals: number };

export const NO_WORK: Work = { busy: false, approvals: 0 };

/**
 * Tells the page whether the assistant is working and how many calls wait for
 * approval (its avatar shows both), and returns whether to show the typing dots: whenever the chat itself isn't
 * moving, before the first token and while the assistant thinks or uses
 * tools, which only the avatar's panel shows.
 */
export function useWorking(
  messages: UIMessage[],
  busy: boolean,
  onWork: (work: Work) => void
) {
  const approvals = pendingApprovals(messages).length;
  useEffect(() => {
    onWork({ busy, approvals });
    return () => onWork(NO_WORK);
  }, [busy, approvals, onWork]);
  const last = messages.at(-1);
  return busy && (last?.role !== "assistant" || workingUnseen(last.parts));
}
