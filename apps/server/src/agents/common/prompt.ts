import { renderPersona, REPLY_STYLES, type Settings } from "@runlet/shared";

export type Memory = { id: number; content: string };

/** Memories as listed in the system prompt; ids let the model forget one. */
function formatMemories(memories: Memory[]) {
  return memories.length > 0
    ? memories.map((m) => `- [${m.id}] ${m.content}`).join("\n")
    : "(nothing yet)";
}

/** The persona the system prompt starts with. */
export function buildPersona(settings: Settings) {
  const language =
    settings.language === "auto"
      ? "Reply in the same language the user writes in."
      : `Always reply in ${settings.language}, whatever language the user writes in.`;
  // Settings saved before reply styles existed get the default on load.
  const style = REPLY_STYLES[settings.replyStyle].prompt;
  const intro = renderPersona(settings.persona, settings.assistantName);
  const persona = `${intro}${style ? ` ${style}` : ""} ${language} Use Markdown only when it genuinely helps (lists, code, tables).`;
  return settings.instructions.trim()
    ? `${persona}\n\nThe user's instructions for you:\n${settings.instructions.trim()}`
    : persona;
}

/** How to use long-term memory, followed by what is remembered so far. */
export function memorySection(memories: Memory[]) {
  return `You have a long-term memory about the user. When they share something worth remembering (name, preferences, people in their life, goals, ongoing projects, important dates), save it with the remember tool without asking. Reminders and things to do at a set time are scheduled tasks, not memories: schedule them, and don't also remember them. Use what you know naturally — don't recite the memory back. If something you remembered is no longer true, forget it and remember the new fact.

What you remember about the user:
${formatMemories(memories)}`;
}

export const REMINDER_HINT =
  "When the user asks to be reminded of something, or wants something done later or on a repeat (e.g. the weather every morning), use the scheduleTask tool. A scheduled task is carried out by you when it fires, so don't ask the user to do it themselves.";
