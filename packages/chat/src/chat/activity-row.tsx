import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { useState } from "react";

import type { ActivityEntry, ChatGroup } from "@cot/shared";

import { ChevronDown, ChevronRight } from "../components/icons";
import { rowTime } from "./history-row";
import { ReplyPart } from "./reply-part";
import { toolDetail, toolTitle } from "./tool-labels";

type Step = UIMessage["parts"][number];

/** A step in one line: the tool and its argument, or how a thought starts. */
function stepText(step: Step | undefined, labels: Record<string, string>) {
  if (step?.type === "reasoning") return step.text.trim();
  if (!step || !isToolUIPart(step)) return "";
  const name = getToolName(step);
  // Untyped per tool, as in tool-chip.tsx.
  const input = step.input as Record<string, unknown> | undefined;
  const detail = toolDetail(name, input);
  const title = toolTitle(name, labels);
  return detail ? `${title} · ${detail}` : title;
}

/** Approvals wait in the chat, so nothing here ever asks for one. */
const noApproval = () => {};

/**
 * One reply's activity: what it was about, its latest step and the time;
 * opened, every step. Mirrors `ActivityRow` in ActivityView.swift.
 */
export function ActivityRow({
  entry,
  group,
  running,
  toolLabels
}: {
  entry: ActivityEntry<Step>;
  group: ChatGroup;
  /** The reply is still being worked on. */
  running: boolean;
  toolLabels: Record<string, string>;
}) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronDown : ChevronRight;
  const at = Date.parse(entry.updatedAt);
  const count = entry.steps.length;
  const meta = [
    ...(running ? ["Working…"] : []),
    ...(Number.isNaN(at) ? [] : [rowTime(at, group)]),
    count === 1 ? "1 step" : `${count} steps`
  ];
  return (
    <div className="activity-entry">
      <button
        type="button"
        className="activity-row"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="activity-text">
          <span className="activity-title">{entry.title}</span>
          <span className="activity-summary">
            {stepText(entry.steps.at(-1), toolLabels)}
          </span>
          <span className="activity-meta">{meta.join(" · ")}</span>
        </span>
        <Chevron />
      </button>
      {open && (
        <div className="activity-steps">
          {entry.steps.map((step, i) => (
            <ReplyPart
              key={i}
              part={step}
              streaming={running}
              labels={toolLabels}
              onApproval={noApproval}
            />
          ))}
        </div>
      )}
    </div>
  );
}
