import type { Agent } from "agents";
import type { UIMessage } from "ai";

import { checkChatChanges, type ExportedChat } from "@cot/shared";

import { Chat } from "./chat";
import { migrateChats } from "./chat-migration";
import { checkChatId, type ChatHistory } from "./history";
import { taskMessage } from "./scheduled-turn";

/** An empty chat nobody wrote in is dropped after this long. */
const EMPTY_CHAT_MS = 24 * 60 * 60 * 1000;

/** The assistant, as far as managing its chat agents needs it. */
type Host = Pick<Agent<Env>, "sql" | "dynamicAgents"> & {
  getMessages(): Promise<UIMessage[]>;
  clearMessages(): Promise<void>;
};

/**
 * The assistant's side of its chats: creating, opening and deleting the
 * `Chat` agents (facets) and keeping the catalog (history.ts) in step. The
 * facet registry decides which chats exist; the catalog lists those with
 * messages. Every entry point first moves conversations saved before chats
 * were separate agents (chat-migration.ts), once per wake.
 */
export class ChatDirectory {
  private migration: Promise<void> | null = null;

  constructor(
    private readonly host: Host,
    private readonly history: () => ChatHistory
  ) {}

  ready() {
    this.migration ??= migrateChats(
      {
        sql: this.host.sql.bind(this.host),
        getMessages: () => this.host.getMessages(),
        clearMessages: () => this.host.clearMessages(),
        chat: (id) => this.chat(id)
      },
      this.history()
    ).catch((error: unknown) => {
      // Try again on the next call rather than staying broken.
      this.migration = null;
      throw error;
    });
    return this.migration;
  }

  /** The chat agent with this id, created if needed. */
  private chat(id: string) {
    return this.host.dynamicAgents.get(Chat, id);
  }

  exists(id: string) {
    return this.host.dynamicAgents.has(Chat, id);
  }

  /**
   * `onBeforeSubAgent`: a 404 for anything but a chat this assistant
   * created, undefined to let the request through.
   */
  async gate(className: string, name: string) {
    await this.ready();
    if (className !== Chat.name || !this.exists(name)) {
      return new Response("Not found", { status: 404 });
    }
    return undefined;
  }

  /** `archived` arrives untyped; anything but true is the main list. */
  async page(cursor: unknown, archived: unknown) {
    await this.ready();
    return this.history().page(cursor, archived === true);
  }

  /** Every chat in one list, for iOS builds from before paging. */
  async list() {
    await this.ready();
    return this.history().list();
  }

  async current() {
    await this.ready();
    const id = this.history().startId();
    await this.chat(id);
    return id;
  }

  /** The main chat, made if needed. */
  async main() {
    await this.ready();
    const id = this.history().mainId();
    await this.chat(id);
    return id;
  }

  async create() {
    await this.ready();
    await this.dropEmpty();
    const id = crypto.randomUUID();
    await this.chat(id);
    return id;
  }

  async open(id: unknown) {
    checkChatId(id);
    await this.ready();
    if (!this.exists(id)) throw new Error("That chat no longer exists.");
    this.history().setActive(id);
    return this.history().list();
  }

  /** Deleting the agent also stops a reply still running in it. */
  async remove(id: unknown) {
    checkChatId(id);
    await this.ready();
    await this.host.dynamicAgents.delete(Chat, id);
    this.history().remove(id);
    return this.history().list();
  }

  async archive(id: unknown, archived: unknown) {
    checkChatId(id);
    if (typeof archived !== "boolean") throw new Error("Bad archive flag.");
    await this.ready();
    this.history().archive(id, archived);
  }

  async rename(id: unknown, title: unknown) {
    checkChatId(id);
    await this.ready();
    this.history().rename(id, title);
  }

  async update(id: unknown, changes: unknown) {
    checkChatId(id);
    const { pinned, archived } = checkChatChanges(changes);
    await this.ready();
    if (archived !== undefined) this.history().archive(id, archived);
    if (pinned !== undefined) this.history().pin(id, pinned);
  }

  async find(query: unknown) {
    await this.ready();
    return this.history().find(query);
  }

  /**
   * Adds a message to a chat (null or gone: the main one), no turn.
   * Returns the chat it went to.
   */
  async post(chatId: string | null, message: UIMessage) {
    const id = chatId && this.exists(chatId) ? chatId : await this.main();
    await (await this.chat(id)).addReport(message);
    return id;
  }

  /**
   * Runs a scheduled task as a turn in the Tasks chat, not the one in use,
   * so it never interrupts a conversation (and the chat in use stays put).
   */
  async runTask(description: string) {
    await this.ready();
    const id = this.history().tasksId();
    await (await this.chat(id)).startTurn(taskMessage(description));
  }

  /** Starts a new chat with `message`, makes it the one in use, returns its id. */
  async startWith(message: UIMessage) {
    const id = await this.create();
    await this.open(id);
    await (await this.chat(id)).startTurn(message);
    return id;
  }

  /** Every chat with its messages, for the account export. */
  async exportAll(): Promise<ExportedChat[]> {
    await this.ready();
    const history = this.history();
    const listed = history.all();
    const known = new Map(listed.map((chat) => [chat.id, chat]));
    const chats: ExportedChat[] = [];
    for (const { name } of this.host.dynamicAgents.list(Chat)) {
      const summary = known.get(name);
      // oxlint-disable-next-line no-await-in-loop -- one chat awake at a time
      const messages = await (await this.chat(name)).getMessages();
      if (!summary && messages.length === 0) continue;
      chats.push({
        id: name,
        title: summary?.title ?? "",
        tasks: summary?.tasks ?? false,
        updatedAt: summary?.updatedAt ?? null,
        pinned: summary?.pinned ?? false,
        archived: summary?.archived ?? false,
        messages
      });
    }
    return chats;
  }

  /** Deletes every chat agent (and stops any reply), for account deletion. */
  async removeAll() {
    await this.ready();
    await Promise.all(
      this.host.dynamicAgents
        .list(Chat)
        .map((chat) => this.host.dynamicAgents.delete(Chat, chat.name))
    );
  }

  /** Chats opened but never written in, except the one in use and the main. */
  private async dropEmpty() {
    const used = this.history().ids();
    const active = this.history().activeId();
    const main = this.history().mainId();
    const tasks = this.history().existingTasksId();
    const stale = this.host.dynamicAgents
      .list(Chat)
      .filter(
        (chat) =>
          Date.now() - chat.createdAt > EMPTY_CHAT_MS &&
          !used.has(chat.name) &&
          chat.name !== active &&
          chat.name !== main &&
          chat.name !== tasks
      );
    await Promise.all(
      stale.map((chat) => this.host.dynamicAgents.delete(Chat, chat.name))
    );
  }
}
