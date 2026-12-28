import { ChevronRight } from "@runlet/chat/components/icons";
import type { ScheduledTask } from "@runlet/shared";

import { taskSubtitle } from "../../lib/tasks";

/**
 * One task: its title over its time and repeat. Opening it shows what it
 * does and its buttons. Mirrors `TaskRow.swift`.
 */
export function TaskCard({
  task,
  onEdit,
  onToggle,
  onDelete
}: {
  task: ScheduledTask;
  onEdit: () => void;
  /** Pauses a running task or resumes a paused one. */
  onToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <details className={`card task ${task.paused ? "paused" : ""}`}>
      <summary>
        <span className="task-heading">
          <strong>{task.title}</strong>
          <span className="muted small">{taskSubtitle(task)}</span>
        </span>
        <ChevronRight size={12} />
      </summary>
      <div className="task-detail">
        <p className="task-text">{task.description}</p>
        <div className="actions">
          <button className="link-btn" onClick={onEdit}>
            Edit
          </button>
          <button className="link-btn" onClick={onToggle}>
            {task.paused ? "Resume" : "Pause"}
          </button>
          <button className="link-btn danger" onClick={onDelete}>
            Delete
          </button>
        </div>
      </div>
    </details>
  );
}
