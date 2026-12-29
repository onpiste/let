import type { UIMessage } from "ai";
import { useEffect } from "react";

import { workingUnseen } from "@cot/shared";

/**
 * Tells the page whether the assistant is working (its avatar shows it), and
 * returns whether to show the typing dots: whenever the chat itself isn't
 * moving, before the first token and while the assistant thinks or uses
 * tools, which only the avatar's panel shows.
 */
export function useWorking(
  messages: UIMessage[],
  busy: boolean,
  onBusy: (busy: boolean) => void
) {
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);
  const last = messages.at(-1);
  return busy && (last?.role !== "assistant" || workingUnseen(last.parts));
}
