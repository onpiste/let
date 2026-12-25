import type { Agent } from "agents";
import type { UIMessage } from "ai";

import {
  CHAT_PAGE_SIZE,
  chatCursor,
  checkChatTitle,
  INLINE_FILE,
  parseChatCursor,
  type ChatPage,
  type ChatSummary
} from "@cot/shared";

import { log } from "../../log/logger";
import { ChatIndex } from "./chat-index";
import { chatMatch, checkQuery } from "./chat-search";
import { generateTitle } from "./title";

type Host = Pick<Agent<Env>, "sql">;

const TITLE_LENGTH = 60;
/** The Tasks chat's title until the user renames it. */
const TASKS_TITLE = "Scheduled tasks";
const SEARCH_RESULTS = 50;
/**
 * A chat still marked as answering after this long lost its turn without
 * reporting back (e.g. deleted mid-turn); stop showing it as running.
 */
const RUNNING_TIMEOUT_MS = 15 * 60 * 1000;

type ChatRow = {
  id: string;
  title: string;
  updated_at: string;
  running_since: number | null;
  archived_at: number | null;
  pinned: number | null;
  unread: number | null;
};

/** The first user text (or attached file name), for the history list. */
function chatTitle(messages: UIMessage[]) {
  for (const message of messages) {
    if (message.role !== "user") continue;
    const files: string[] = [];
    let text = "";
    for (const part of message.parts) {
      if (part.type === "file") files.push(part.filename ?? "file");
      if (part.type !== "text") continue;
      text += part.text.replace(INLINE_FILE, (_, name: string) => {
        files.push(name);
        return "";
      });
    }
    const title = (text.trim() || files.join(", ")).replace(/\s+/g, " ");
    if (title) return title.slice(0, TITLE_LENGTH);
  }
  return "New chat";
}

/** Callable arguments arrive untyped from the client. */
export function checkChatId(id: unknown): asserts id is string {
  if (typeof id !== "string" || !id || id.length > 64) {
    throw new Error("Bad chat id.");
  }
}

/**
 * Stamps each assistant reply with `createdAt` (epoch ms) when its stream
 * starts, so clients can show the time after a long pause. A resumed turn
 * keeps the stamp it already has (Think does not overwrite existing keys).
 * A reply cut off at the length limit is marked `truncated` as it ends.
 */
export function stampCreatedAt({
  part
}: {
  part: { type: string; finishReason?: unknown };
}) {
  if (part.type === "start") return { createdAt: Date.now() };
  // Cut off at the length limit: clients offer Continue (`replyTruncated`).
  if (part.type === "finish" && part.finishReason === "length") {
    return { truncated: true };
  }
  return undefined;
}

/**
 * The catalog of the user's chats, kept by the assistant. Each conversation
 * lives in its own `Chat` agent (chat.ts); after every turn it reports its
 * messages here, which updates the title, the history list and the search
 * index (chat-index.ts) the model and the history drawer use.
 */
export class ChatHistory {
  /** Makes sure its tables exist, so every method can rely on them. */
  constructor(private readonly host: Host) {
    this.ensureTables();
  }

  private get index() {
    return new ChatIndex(this.host);
  }

  private ensureTables() {
    this.host.sql`CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`;
    // Snapshots from when one conversation was swapped in and out; read once
    // by chat-migration.ts and emptied.
    this.host.sql`CREATE TABLE IF NOT EXISTS chat_messages (
      chat_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      json TEXT NOT NULL,
      PRIMARY KEY (chat_id, seq)
    )`;
    this.host.sql`CREATE TABLE IF NOT EXISTS chat_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`;
    const columns = this.host.sql<{ name: string }>`
      SELECT name FROM pragma_table_info('chats')`;
    if (!columns.some((column) => column.name === "running_since")) {
      this.host.sql`ALTER TABLE chats ADD COLUMN running_since INTEGER`;
    }
    if (!columns.some((column) => column.name === "archived_at")) {
      this.host.sql`ALTER TABLE chats ADD COLUMN archived_at INTEGER`;
    }
    if (!columns.some((column) => column.name === "pinned")) {
      this.host.sql`ALTER TABLE chats ADD COLUMN pinned INTEGER`;
    }
    if (!columns.some((column) => column.name === "unread")) {
      this.host.sql`ALTER TABLE chats ADD COLUMN unread INTEGER`;
    }
    this.index.ensure();
  }

  /** The chat last written in, which Telegram talks into. */
  activeId() {
    const [row] = this.host.sql<{ value: string }>`
      SELECT value FROM chat_state WHERE key = 'active'`;
    if (row) return row.value;
    return this.setActive(crypto.randomUUID());
  }

  setActive(id: string) {
    this.host.sql`INSERT OR REPLACE INTO chat_state (key, value)
      VALUES ('active', ${id})`;
    return id;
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
    this.host.sql`INSERT INTO chat_state (key, value) VALUES ('tasks', ${id})`;
    this.host.sql`INSERT OR REPLACE INTO chat_state (key, value)
      VALUES (${`title:${id}`}, ${TASKS_TITLE})`;
    return id;
  }

  /** The Tasks chat's id, or null before the first task ran. */
  existingTasksId() {
    const [row] = this.host.sql<{ value: string }>`
      SELECT value FROM chat_state WHERE key = 'tasks'`;
    return row?.value ?? null;
  }

  /** Ids of the chats that have messages. */
  ids() {
    return new Set(
      this.host.sql<{ id: string }>`SELECT id FROM chats`.map((r) => r.id)
    );
  }

  /** A title the model wrote, which wins over the first-message fallback. */
  private namedTitle(id: string) {
    const [row] = this.host.sql<{ value: string }>`
      SELECT value FROM chat_state WHERE key = ${`title:${id}`}`;
    return row?.value ?? null;
  }

  /**
   * Saves what a chat now holds. `running` is true while a turn is in
   * flight, false when one ended and null to leave it as it is.
   */
  record(id: string, messages: UIMessage[], running: boolean | null) {
    if (messages.length === 0) return;
    const title = this.namedTitle(id) ?? chatTitle(messages);
    const now = new Date().toISOString();
    this.host.sql`INSERT INTO chats (id, title, updated_at)
      VALUES (${id}, ${title}, ${now})
      ON CONFLICT (id) DO UPDATE SET title = excluded.title,
        updated_at = excluded.updated_at`;
    if (running !== null) this.setRunning(id, running);
    this.index.put(id, messages);
  }

  /** Rewrites a chat's search entries without touching its date. */
  reindex(id: string, messages: UIMessage[]) {
    this.index.put(id, messages);
  }

  /** A turn starting in an archived chat brings it back to the list. */
  setRunning(id: string, running: boolean) {
    this.host
      .sql`UPDATE chats SET running_since = ${running ? Date.now() : null}
      WHERE id = ${id}`;
    if (running) {
      this.host.sql`UPDATE chats SET archived_at = NULL WHERE id = ${id}`;
    }
  }

  /**
   * Names a chat once it has a first exchange. A failure keeps the
   * first-message title, and the next reply tries again.
   */
  async autoTitle(ai: Ai, id: string, messages: UIMessage[]) {
    if (this.namedTitle(id)) return;
    if (!messages.some((m) => m.role === "assistant")) return;
    let title: string | null = null;
    try {
      title = await generateTitle(ai, messages);
    } catch (error) {
      // Cosmetic: the list keeps the first-message title.
      log.warn("chat", "Title failed", { chatId: id, error: String(error) });
    }
    // The chat may have been deleted, or renamed by the user, while the
    // model was thinking.
    if (!title || !this.ids().has(id) || this.namedTitle(id)) return;
    this.host.sql`INSERT OR REPLACE INTO chat_state (key, value)
      VALUES (${`title:${id}`}, ${title})`;
    this.host.sql`UPDATE chats SET title = ${title} WHERE id = ${id}`;
  }

  /**
   * The user's own title. Stored like a model-written one, so the model
   * never renames the chat again.
   */
  rename(id: string, title: unknown) {
    const clean = checkChatTitle(title);
    if (!this.ids().has(id)) throw new Error("That chat no longer exists.");
    this.host.sql`INSERT OR REPLACE INTO chat_state (key, value)
      VALUES (${`title:${id}`}, ${clean})`;
    this.host.sql`UPDATE chats SET title = ${clean} WHERE id = ${id}`;
  }

  /**
   * Archives a chat, or brings it back: archived chats leave the history
   * list for its Archived view but keep their messages and stay searchable.
   * An archived chat is no longer the one in use, so Telegram moves on.
   */
  archive(id: string, archived: boolean) {
    if (!this.ids().has(id)) throw new Error("That chat no longer exists.");
    // An archived chat leaves the pinned ones too.
    this.host
      .sql`UPDATE chats SET archived_at = ${archived ? Date.now() : null},
      pinned = CASE WHEN ${archived ? 1 : 0} = 1 THEN NULL ELSE pinned END
      WHERE id = ${id}`;
    if (archived && id === this.activeId()) this.setActive(crypto.randomUUID());
  }

  /**
   * A reply that ended with nobody looking at the chat (Telegram, a
   * scheduled task, a client that moved on) leaves it unread until opened.
   */
  setUnread(id: string, unread: boolean) {
    this.host.sql`UPDATE chats SET unread = ${unread ? 1 : null}
      WHERE id = ${id}`;
  }

  /** Keeps a chat at the top of the list, or not. */
  pin(id: string, pinned: boolean) {
    if (!this.ids().has(id)) throw new Error("That chat no longer exists.");
    this.host.sql`UPDATE chats SET pinned = ${pinned ? 1 : null}
      WHERE id = ${id}`;
  }

  /**
   * Whether the user is likely chatting now: a chat is answering, or was
   * written in since `quietMs` ago. Background work waits for it to end.
   */
  active(quietMs: number) {
    const now = Date.now();
    const since = new Date(now - quietMs).toISOString();
    const [row] = this.host.sql<{ n: number }>`
      SELECT COUNT(*) AS n FROM chats WHERE updated_at > ${since}
        OR running_since > ${now - RUNNING_TIMEOUT_MS}`;
    return (row?.n ?? 0) > 0;
  }

  /** Every chat not archived, newest first. */
  list(): ChatSummary[] {
    return this.summaries(this.host.sql<ChatRow>`
      SELECT id, title, updated_at, running_since, archived_at, pinned, unread
      FROM chats WHERE archived_at IS NULL
      ORDER BY updated_at DESC, id DESC`);
  }

  /** Every chat, archived ones too, newest first (search, export). */
  all(): ChatSummary[] {
    return this.summaries(this.host.sql<ChatRow>`
      SELECT id, title, updated_at, running_since, archived_at, pinned, unread
      FROM chats ORDER BY updated_at DESC, id DESC`);
  }

  /**
   * One page of the history list, or of the archived chats, after `cursor`
   * (the `listChatPage` callable). Pinned chats are left out of the list
   * and sent apart, all of them, with its first page. Keyset paging: a chat updated meanwhile
   * moves to the top rather than shifting every later page.
   */
  page(cursor: unknown, archived: boolean): ChatPage {
    const after = parseChatCursor(cursor);
    // One extra row says whether another page follows.
    const limit = CHAT_PAGE_SIZE + 1;
    const flag = archived ? 1 : 0;
    // Archived chats are never pinned, so this only filters the main list.
    const rows = after
      ? this.host.sql<ChatRow>`
          SELECT id, title, updated_at, running_since, archived_at, pinned, unread
          FROM chats
          WHERE (archived_at IS NOT NULL) = ${flag} AND pinned IS NULL
            AND (updated_at < ${after.updatedAt}
              OR (updated_at = ${after.updatedAt} AND id < ${after.id}))
          ORDER BY updated_at DESC, id DESC LIMIT ${limit}`
      : this.host.sql<ChatRow>`
          SELECT id, title, updated_at, running_since, archived_at, pinned, unread
          FROM chats
          WHERE (archived_at IS NOT NULL) = ${flag} AND pinned IS NULL
          ORDER BY updated_at DESC, id DESC LIMIT ${limit}`;
    const chats = this.summaries(rows.slice(0, CHAT_PAGE_SIZE));
    const last = chats.at(-1);
    const next = rows.length > CHAT_PAGE_SIZE && last ? chatCursor(last) : null;
    if (after || archived) return { chats, next };
    const pinned = this.summaries(this.host.sql<ChatRow>`
      SELECT id, title, updated_at, running_since, archived_at, pinned, unread
      FROM chats WHERE pinned IS NOT NULL AND archived_at IS NULL
      ORDER BY updated_at DESC, id DESC`);
    return { chats, next, pinned };
  }

  private summaries(rows: ChatRow[]): ChatSummary[] {
    const active = this.activeId();
    const tasks = this.existingTasksId();
    const now = Date.now();
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updated_at,
      active: row.id === active,
      tasks: row.id === tasks,
      archived: row.archived_at !== null,
      running:
        row.running_since !== null &&
        now - row.running_since < RUNNING_TIMEOUT_MS,
      ...(row.pinned !== null && { pinned: true }),
      ...(row.unread !== null && { unread: true })
    }));
  }

  remove(id: string) {
    this.host.sql`DELETE FROM chat_messages WHERE chat_id = ${id}`;
    this.host.sql`DELETE FROM chats WHERE id = ${id}`;
    this.host.sql`DELETE FROM chat_state WHERE key = ${`title:${id}`}`;
    this.index.drop(id);
    if (id === this.activeId()) this.setActive(crypto.randomUUID());
    // The next task starts a new Tasks chat, titled again.
    if (id === this.existingTasksId()) {
      this.host.sql`DELETE FROM chat_state WHERE key = 'tasks'`;
    }
  }

  /** Earlier chats matching `query`, outside the chat asking. */
  search(query: string, exceptId: string) {
    return this.index.search(query, exceptId);
  }

  /**
   * The history list filtered to chats whose title or text contains `query`
   * (the `searchChats` callable), each with a snippet around the match.
   * Archived chats are searched too, marked as such.
   */
  find(query: unknown): ChatSummary[] {
    const needle = checkQuery(query);
    const all = this.all();
    if (!needle) return all;
    const texts = this.index.firstMatches(needle);
    const results: ChatSummary[] = [];
    for (const chat of all) {
      const snippet = chatMatch(chat.title, texts.get(chat.id), needle);
      if (snippet !== null) results.push({ ...chat, snippet });
    }
    return results.slice(0, SEARCH_RESULTS);
  }

  /** The messages around `seq` in a saved chat. */
  read(id: string, seq: number) {
    checkChatId(id);
    return this.index.read(id, seq);
  }
}
