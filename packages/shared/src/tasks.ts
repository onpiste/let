/** When a scheduled task runs. */
export type TaskSchedule =
  | { kind: "once"; /** ISO timestamp. */ at: string }
  | { kind: "cron"; cron: string }
  | { kind: "interval"; seconds: number };

/** A scheduled task (reminder), shown on the Tasks page. */
export type ScheduledTask = {
  id: string;
  /** A few words naming the task; the Tasks page shows this, not the text. */
  title: string;
  /** The instruction carried out when the task runs. */
  description: string;
  schedule: TaskSchedule;
  /** ISO timestamp of the next run; null while paused. */
  nextRun: string | null;
  paused: boolean;
};

/** The longest title a task keeps. */
export const TASK_TITLE_LENGTH = 40;

/**
 * A task's title, trimmed to `TASK_TITLE_LENGTH`. Tasks made before titles
 * existed have none: they show the start of their instruction instead, up
 * to the first sentence end or line break.
 */
export function taskTitle(title: string | undefined, description: string) {
  const text = (title?.trim() || description.trim().split(/[\n。！？.!?]/)[0])
    ?.trim()
    .replace(/\s+/g, " ");
  const name = text || description.trim();
  return name.length > TASK_TITLE_LENGTH
    ? `${name.slice(0, TASK_TITLE_LENGTH - 1).trimEnd()}…`
    : name;
}
