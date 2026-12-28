import type { MessageVersion } from "@runlet/shared";

import { ChevronLeft, ChevronRight } from "../components/icons";

/**
 * "‹ 2/3 ›" under a message that was edited or regenerated: steps between
 * its versions, each with the conversation that followed it. Mirrors
 * `VersionNavView.swift`.
 */
export function VersionNav({
  version,
  onStep
}: {
  version: MessageVersion;
  onStep: (delta: number) => void;
}) {
  const { index, count } = version;
  return (
    <span className="version-nav">
      <button
        type="button"
        className="msg-action"
        aria-label="Previous version"
        title="Previous version"
        disabled={index === 0}
        onClick={() => onStep(-1)}
      >
        <ChevronLeft size={12} />
      </button>
      <span aria-label={`Version ${index + 1} of ${count}`}>
        {index + 1}/{count}
      </span>
      <button
        type="button"
        className="msg-action"
        aria-label="Next version"
        title="Next version"
        disabled={index === count - 1}
        onClick={() => onStep(1)}
      >
        <ChevronRight size={12} />
      </button>
    </span>
  );
}
