import { CotMark } from "./cot-mark";

/** The line under the avatar, and its button's label. */
export function assistantStatus(connected: boolean, busy: boolean) {
  if (!connected) return "Reconnecting…";
  return busy ? "Working…" : "Connected";
}

/**
 * The assistant's avatar in a disc (an emoji or initials from settings, else
 * the spark), ringed while it works. Mirrors `AssistantAvatar.swift`.
 */
export function AssistantAvatar({
  avatar,
  busy,
  large = false
}: {
  avatar: string;
  busy: boolean;
  large?: boolean;
}) {
  return (
    <span
      className={`avatar ${large ? "large" : ""} ${busy ? "busy" : ""}`}
      aria-hidden="true"
    >
      {avatar || <CotMark size={large ? 40 : 16} className="" />}
    </span>
  );
}
