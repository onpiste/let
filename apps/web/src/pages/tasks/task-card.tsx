import type { ScheduledTask } from "@cot/shared";

import { describeSchedule } from "../../lib/tasks";

/** "Dec 8, 2026, 9:00 AM": no seconds, like `ScheduledTask.swift`. */
function nextRunText(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

/**
 * One task, folded to its title and when it next runs; opening it shows
 * what it does, how it repeats and its buttons. Mirrors the rows of
 * `TasksView.swift`.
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
        <strong>{task.title}</strong>
        <span className="muted">
          {task.paused
            ? "Paused"
            : task.nextRun
              ? nextRunText(task.nextRun)
              : ""}
        </span>
      </summary>
      <div className="task-detail">
        <p className="task-text">{task.description}</p>
        <span className="muted small">{describeSchedule(task.schedule)}</span>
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
