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
 * to the first sentence end or line break. A dot inside a URL or a number
 * ends nothing.
 */
export function taskTitle(title: string | undefined, description: string) {
  const text = (
    title?.trim() || description.trim().split(/[\n。！？]|[.!?](?=\s|$)/)[0]
  )
    ?.trim()
    .replace(/\s+/g, " ");
  const name = text || description.trim();
  return name.length > TASK_TITLE_LENGTH
    ? `${name.slice(0, TASK_TITLE_LENGTH - 1).trimEnd()}…`
    : name;
}

const DAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday"
];

/** A cron weekday, 0 to 7 (0 and 7 are Sunday) or a name such as `MON`. */
function weekday(text: string) {
  if (/^[0-7]$/.test(text)) return Number(text);
  const day = DAYS.findIndex(
    (name) => name.slice(0, 3).toLowerCase() === text.toLowerCase()
  );
  return day === -1 ? null : day;
}

/** The days a cron weekday field names, or null if it isn't a plain list. */
function weekdays(field: string) {
  const days = new Set<number>();
  for (const part of field.split(",")) {
    const ends = part.split("-").map(weekday);
    const from = ends[0] ?? null;
    const to = ends.length > 1 ? (ends[1] ?? null) : from;
    if (ends.length > 2 || from === null || to === null || from > to) {
      return null;
    }
    for (let day = from; day <= to; day++) days.add(day % 7);
  }
  return days;
}

/**
 * How often a cron runs in words, and at which minute of the user's day; null
 * for one with no short description. The server runs crons in UTC, so the
 * time and the weekdays move by the user's offset. Mirrored by
 * `TaskRepeat.swift`.
 */
export function cronRepeat(cron: string, utcOffsetMinutes: number) {
  const fields = cron.trim().split(/\s+/);
  const [minute = "", hour = "", date = "", month = "", day = ""] = fields;
  if (fields.length !== 5 || month !== "*") return null;
  if (!/^\d+$/.test(minute) || !/^\d+$/.test(hour)) return null;
  if (Number(minute) > 59 || Number(hour) > 23) return null;

  const local = Number(hour) * 60 + Number(minute) + utcOffsetMinutes;
  const shift = Math.floor(local / 1440);
  const minutes = local - shift * 1440;

  if (date !== "*") {
    return /^\d+$/.test(date) && day === "*"
      ? { text: "Every month", minutes }
      : null;
  }
  if (day === "*") return { text: "Every day", minutes };
  const utcDays = weekdays(day);
  if (!utcDays) return null;
  const runs = new Set([...utcDays].map((d) => (d + shift + 7) % 7));
  const names = DAYS.filter((_, i) => runs.has(i));
  if (names.length === 7) return { text: "Every day", minutes };
  if (names.length === 5 && !runs.has(0) && !runs.has(6)) {
    return { text: "Weekdays", minutes };
  }
  return {
    text:
      names.length === 1
        ? `Every ${names[0]}`
        : names.map((name) => name.slice(0, 3)).join(", "),
    minutes
  };
}
