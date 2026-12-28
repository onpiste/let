import { cronRepeat, type ScheduledTask } from "@runlet/shared";

// Mirrors `ScheduledTask.swift`: the same groups and the same words.

function timeText(date: Date) {
  return date.toLocaleTimeString(undefined, { timeStyle: "short" });
}

/** How often a task runs, and its time of day where the schedule tells. */
function describeRepeat({ schedule, nextRun }: ScheduledTask) {
  switch (schedule.kind) {
    case "once":
      return {
        text: "Once",
        time: new Date(schedule.at).toLocaleString(undefined, {
          dateStyle: "medium",
          timeStyle: "short"
        })
      };
    case "cron": {
      // The offset on the day it runs, which daylight saving may change.
      const day = nextRun ? new Date(nextRun) : new Date();
      const repeat = cronRepeat(schedule.cron, -day.getTimezoneOffset());
      if (!repeat) return { text: `Repeats (${schedule.cron})`, time: null };
      day.setHours(0, repeat.minutes, 0, 0);
      return { text: repeat.text, time: timeText(day) };
    }
    case "interval":
      return {
        text:
          schedule.seconds >= 60 && schedule.seconds % 60 === 0
            ? `Every ${schedule.seconds / 60} min`
            : `Every ${schedule.seconds} s`,
        time: null
      };
  }
}

/**
 * The line under a task's title, "6:30 AM · Weekdays". The day is in the
 * group's heading, so only a paused one-off, which has none, gives its date.
 */
export function taskSubtitle(task: ScheduledTask) {
  const { text, time } = describeRepeat(task);
  const when = task.nextRun ? timeText(new Date(task.nextRun)) : time;
  return when ? `${when} · ${text}` : text;
}

/** "Today", "Tomorrow" or "Thursday, Dec 24", with the year if not this one. */
function dayText(date: Date) {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === tomorrow.toDateString()) return "Tomorrow";
  return date.toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric"
  });
}

/** Tasks under the day they next run, in the server's order; paused last. */
export function groupTasks(tasks: ScheduledTask[]) {
  const groups = new Map<string, ScheduledTask[]>();
  for (const task of tasks) {
    const title = task.nextRun ? dayText(new Date(task.nextRun)) : "Paused";
    groups.set(title, [...(groups.get(title) ?? []), task]);
  }
  return [...groups].map(([title, items]) => ({ title, items }));
}
