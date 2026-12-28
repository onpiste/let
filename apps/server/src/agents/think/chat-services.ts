import type { MCPClientManager } from "agents/mcp/client";
import type { UIMessage } from "ai";
import { RpcTarget } from "cloudflare:workers";

import {
  ARTIFACT_MIME_TYPES,
  artifactFileName,
  chatPath,
  type Artifact,
  type EmailDraft,
  type Settings,
  type Skill
} from "@runlet/shared";

import type { Feed } from "../../feed/feed";
import type { EmailFeature } from "../../integrations/email/feature";
import { log } from "../../log/logger";
import { keenableEnabled } from "../../tools/keenable";
import { setReminder, type ReminderAgent } from "../common/reminders";
import { countTurn } from "../common/usage";
import type { ChatHistory } from "./history";
import { paidByUser } from "./model";
import type { ResearchJobs } from "./research-jobs";
import type { AssistantStore } from "./store";
import { buildSystemPrompt } from "./system-prompt";
import { Tasks, type TaskChange } from "./tasks";
import type { AssistantServices } from "./tools";
import type { Json, McpToolInfo } from "./tools/mcp";
import { findOnWeb } from "./web-search";

/** Everything a chat needs from the assistant to run one turn. */
export type TurnSetup = {
  settings: Settings;
  instructions: string;
  /** Set when the turn is over a usage limit; shown instead of a reply. */
  refusal: string | null;
  skills: Skill[];
  webSearch: boolean;
  deepResearch: boolean;
  email: boolean;
  /** This is the main chat (history.ts `mainId`). */
  main: boolean;
  mcp: McpToolInfo[];
};

/** How long a turn waits for MCP servers that are still connecting. */
const MCP_WAIT_MS = 5000;

/** The parts of the assistant that its chats use. */
export type ChatServicesHost = {
  env: Env;
  agent: ReminderAgent;
  store: AssistantStore;
  history: ChatHistory;
  research: ResearchJobs;
  /** The inbox exists once the assistant has an address. */
  email: Pick<EmailFeature, "address" | "inbox" | "send">;
  mcp: MCPClientManager;
  feed: Pick<Feed, "follow" | "unfollow" | "guide">;
  /** Messages the owner on Telegram, outside the chat. */
  notifyMessenger: (text: string) => Promise<void>;
  /** Sends the owner a file on Telegram (an artifact it can't show). */
  sendMessengerFile: (file: {
    name: string;
    content: string;
    type: string;
    caption: string;
  }) => Promise<void>;
  /**
   * Tells the owner, on every channel, what a scheduled task came to;
   * `path` (chatPath) opens the reply.
   */
  notifyTask: (
    description: string,
    reply: string | null,
    path: string
  ) => Promise<void>;
};

/**
 * What the assistant does for one of its chats. The chats are separate
 * agents (chat.ts) with their own storage, while memory, settings, reminders,
 * the inbox, MCP connections and usage limits are the user's and live in the
 * assistant; a chat gets this object over Durable Object RPC (never from a
 * browser: it is not a callable) and its tools call back through it.
 */
export class ChatServices extends RpcTarget implements AssistantServices {
  constructor(
    private readonly chatId: string,
    private readonly host: ChatServicesHost
  ) {
    super();
  }

  /**
   * Called before every turn; `newTurn` is false for continuations,
   * `unattended` true when nobody can run commands (Telegram, a schedule)
   * and `scheduled` true for a task's turn, which leaves the chat in use as
   * it is.
   */
  async turn(
    newTurn: boolean,
    unattended: boolean,
    scheduled: boolean
  ): Promise<TurnSetup> {
    const { store, history, research, env, mcp } = this.host;
    store.ensureTables();
    const settings = store.getSettings();
    const refusal = newTurn
      ? countTurn(store, env, paidByUser(settings))
      : null;
    if (newTurn && !scheduled) history.setActive(this.chatId);
    history.setRunning(this.chatId, true);
    const skills = store.listSkills();
    const main = this.chatId === history.mainId();
    const deepResearch = research.key() !== null;
    const webSearch = deepResearch || keenableEnabled(env);
    await mcp.waitForConnections({ timeout: MCP_WAIT_MS });
    return {
      settings,
      refusal,
      instructions: buildSystemPrompt({
        settings,
        memories: store.listMemories(),
        commandsAllowed: !unattended,
        emailAddress: this.host.email.address(),
        skills,
        webSearch,
        main,
        deepResearch
      }),
      skills,
      webSearch,
      deepResearch,
      email: this.host.email.address() !== null,
      main,
      mcp: mcp.listTools().map((tool) => ({
        serverId: tool.serverId,
        name: tool.name,
        description: tool.description ?? null,
        // Plain JSON Schema from the MCP server.
        inputSchema: (tool.inputSchema as Json | undefined) ?? {
          type: "object"
        },
        hints: {
          readOnly: tool.annotations?.readOnlyHint ?? null,
          destructive: tool.annotations?.destructiveHint ?? null
        }
      }))
    };
  }

  /** A Telegram turn failed; Think itself posts nothing then (chat.ts). */
  async messengerFailed(text: string) {
    await this.host.notifyMessenger(text);
  }

  /**
   * The chat's messages after a turn ended (or a report was added).
   * `watched`: a client has the chat open, so the reply was seen.
   */
  async saved(messages: UIMessage[], turnEnded: boolean, watched: boolean) {
    const { history, env } = this.host;
    history.record(this.chatId, messages, turnEnded ? false : null);
    if (turnEnded && !watched) history.setUnread(this.chatId, true);
    await history.autoTitle(env.AI, this.chatId, messages);
  }

  /** A client opened the chat, so a reply it was waiting on is seen. */
  async seen() {
    this.host.history.setUnread(this.chatId, false);
  }

  // ── Memory ──────────────────────────────────────────────────────────

  async addMemory(content: string) {
    this.host.store.addMemory(content);
  }

  async removeMemory(id: number) {
    this.host.store.removeMemory(id);
  }

  // ── Persona ─────────────────────────────────────────────────────────

  /** Only reached once the owner approved the call in the chat. */
  async updatePersona(change: { persona?: string; instructions?: string }) {
    const settings = this.host.store.updateSettings(change);
    log.info("settings", "Persona updated from chat", {
      persona: change.persona !== undefined,
      instructions: change.instructions !== undefined
    });
    return settings.persona
      ? "Saved. The new persona applies from the next message."
      : "Saved. The default persona applies from the next message.";
  }

  // ── Earlier chats ───────────────────────────────────────────────────

  async searchChats(query: string) {
    return this.host.history.search(query, this.chatId);
  }

  async readChat(id: string, seq: number) {
    return this.host.history.read(id, seq);
  }

  // ── Reminders ───────────────────────────────────────────────────────

  /**
   * A scheduled task's turn ended; `reply` is what the model answered, in
   * the message `messageId` when it saved one.
   */
  async taskDone(
    description: string,
    reply: string | null,
    messageId?: string
  ) {
    await this.host.notifyTask(
      description,
      reply,
      chatPath(this.chatId, messageId)
    );
  }

  async setReminder(
    when: Date | string | number,
    description: string,
    title?: string
  ) {
    return setReminder(
      this.host.agent,
      this.host.env,
      when,
      description,
      title
    );
  }

  private get tasks() {
    return new Tasks(this.host.agent);
  }

  async listTasks() {
    return this.tasks.list();
  }

  async updateTask(id: string, change: TaskChange) {
    return this.tasks.update(id, change);
  }

  async pauseTask(id: string) {
    return this.tasks.pause(id);
  }

  async resumeTask(id: string) {
    return this.tasks.resume(id);
  }

  async deleteTask(id: string) {
    return this.tasks.remove(id);
  }

  // ── Web ─────────────────────────────────────────────────────────────

  async searchWeb(query: string) {
    return findOnWeb(this.host.env, this.host.research, query);
  }

  async deepResearch(topic: string) {
    return this.host.research.start(topic, this.chatId);
  }

  // ── Feed ────────────────────────────────────────────────────────────

  async followTopic(topic: string) {
    return this.host.feed.follow(topic);
  }

  async unfollowTopic(topic: string) {
    return this.host.feed.unfollow(topic);
  }

  async guideFeed(guidance: string) {
    return this.host.feed.guide(guidance);
  }

  // ── Inbox ───────────────────────────────────────────────────────────

  private get inbox() {
    if (!this.host.email.address()) throw new Error("There is no inbox.");
    return this.host.email.inbox;
  }

  async listEmails(limit: number, offset: number) {
    return this.inbox.list(limit, offset);
  }

  async searchEmails(query: string, limit: number) {
    return this.inbox.search(query, limit);
  }

  async readEmail(id: number) {
    return this.inbox.get(id);
  }

  /** Only reached once the owner approved the call in the chat. */
  async sendEmail(draft: EmailDraft) {
    return this.host.email.send(draft);
  }

  // ── Artifacts ───────────────────────────────────────────────────────

  /** A Telegram turn's artifact, sent as a file there. */
  async sendArtifact(artifact: Artifact) {
    try {
      await this.host.sendMessengerFile({
        name: artifactFileName(artifact),
        content: artifact.content,
        type: ARTIFACT_MIME_TYPES[artifact.kind],
        caption: artifact.title
      });
    } catch (error) {
      // The model is told and can say so; the artifact is still in the app.
      log
        .with({ chatId: this.chatId })
        .warn("telegram", "Artifact file not sent", { error: String(error) });
      throw error;
    }
  }

  // ── MCP ─────────────────────────────────────────────────────────────

  async callMcp(serverId: string, name: string, args: Record<string, Json>) {
    const result = await this.host.mcp.callTool({
      serverId,
      name,
      arguments: args
    });
    if (result.isError) {
      const first = Array.isArray(result.content) ? result.content[0] : null;
      throw new Error(
        first?.type === "text" && first.text ? first.text : "Tool call failed"
      );
    }
    // Plain JSON from the MCP server, cloned so it crosses RPC as data.
    return JSON.parse(JSON.stringify(result)) as Json;
  }
}
