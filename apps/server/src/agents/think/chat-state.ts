import type { Agent } from "agents";

/** The Tasks chat's title until the user renames it. */
const TASKS_TITLE = "Scheduled tasks";
const MAIN_TITLE = "Main chat";
/** How long after its last use a chat, not the main one, opens on start. */
const RESUME_MS = 60 * 60 * 1000;

/**
 * Which chat plays which part (the main one, the one in use, the one tasks
 * run in), and their fixed titles: single values in the catalog's
 * `chat_state` table, which `ChatHistory` creates.
 */
export class ChatState {
  constructor(protected readonly host: Pick<Agent<Env>, "sql">) {}

  protected state(key: string) {
    const [row] = this.host.sql<{ value: string }>`
      SELECT value FROM chat_state WHERE key = ${key}`;
    return row?.value ?? null;
  }

  protected setState(key: string, value: string) {
    this.host.sql`INSERT OR REPLACE INTO chat_state (key, value)
      VALUES (${key}, ${value})`;
  }

  protected dropState(key: string) {
    this.host.sql`DELETE FROM chat_state WHERE key = ${key}`;
  }

  /**
   * The main chat: the one running conversation for everything, which every
   * account has from the start. Telegram talks into it, and it opens on
   * start. Titled like the Tasks chat, so the model won't rename it.
   */
  mainId() {
    const existing = this.state("main");
    if (existing) return existing;
    const id = crypto.randomUUID();
    this.setState("main", id);
    this.setState(`title:${id}`, MAIN_TITLE);
    return id;
  }

  /** The chat last opened or written in; the main one before any was. */
  activeId() {
    return this.state("active") ?? this.mainId();
  }

  setActive(id: string) {
    this.setState("active", id);
    this.setState("active_at", String(Date.now()));
  }

  /**
   * The chat to open on start: the one in use if that was a moment ago (a
   * reload, another device), otherwise the main one.
   */
  startId() {
    const usedAt = Number(this.state("active_at") ?? 0);
    return Date.now() - usedAt < RESUME_MS ? this.activeId() : this.mainId();
  }

  /**
   * The chat scheduled tasks run in, kept apart from the conversations the
   * user is having so a task never lands in the middle of one. Made on first
   * use, with a fixed title the model won't rename.
   */
  tasksId() {
    const existing = this.existingTasksId();
    if (existing) return existing;
    const id = crypto.randomUUID();
    this.setState("tasks", id);
    this.setState(`title:${id}`, TASKS_TITLE);
    return id;
  }

  /** The Tasks chat's id, or null before the first task ran. */
  existingTasksId() {
    return this.state("tasks");
  }
}
