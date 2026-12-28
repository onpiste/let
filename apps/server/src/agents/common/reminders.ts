import type { Agent } from "agents";

import { taskTitle } from "@runlet/shared";

/**
 * What a scheduled task stores: a short title for the Tasks page and the
 * instruction it carries out. Tasks scheduled before titles stored the
 * instruction alone, as a string.
 */
export type TaskPayload = { title: string; description: string };

/** A stored payload of either shape, as a `TaskPayload`. */
export function readTaskPayload(payload: unknown): TaskPayload {
  if (typeof payload === "string") {
    return { title: taskTitle(undefined, payload), description: payload };
  }
  // The SDK hands back the JSON it stored; only this module writes it.
  const p = payload as Partial<TaskPayload> | null;
  const description = typeof p?.description === "string" ? p.description : "";
  return { title: taskTitle(p?.title, description), description };
}

/** An agent that can fire reminders through its `executeTask` callback. */
export type ReminderAgent = Agent<Env> & {
  executeTask(payload: TaskPayload | string): Promise<void>;
};

/**
 * Reminder logic used by the Think assistant: the tool wrappers live in
 * think/tools; the scheduling itself is plain Agents SDK.
 */
export async function setReminder(
  agent: ReminderAgent,
  env: Env,
  when: Date | number | string,
  description: string,
  title?: string
) {
  const max = Number(env.MAX_REMINDERS) || 0;
  if (max > 0 && reminders(agent).length >= max) {
    return `You already have ${max} reminders, the most allowed. Cancel one first.`;
  }
  const payload = { title: taskTitle(title, description), description };
  await agent.schedule(when, "executeTask", payload, { idempotent: true });
  return `Reminder set: "${payload.title}" (${when instanceof Date ? when.toISOString() : when})`;
}

/** Only reminders; the SDK may keep other schedules of its own. */
function reminders(agent: ReminderAgent) {
  return agent.getSchedules().filter((s) => s.callback === "executeTask");
}
