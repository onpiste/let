import type { AppsStatus } from "./apps";
import type { BrowserLinkStatus } from "./browser-link";
import type { ChatChanges, ChatPage, ChatSummary } from "./chats";
import type {
  EmailCategory,
  EmailDetail,
  EmailPolicy,
  EmailStatus,
  InboxPage
} from "./email";
import type { FeedPage, FeedPatch, FeedRating, FeedStatus } from "./feed";
import type { MemoryItem } from "./memory";
import type { ChatModel, MessageVersions } from "./messages";
import type { PushDevice, PushStatus, WebPushSubscription } from "./push";
import type { ResearchJob } from "./research";
import type { PublicSettings, SettingsPatch } from "./settings";
import type { Skill } from "./skills";
import type { ScheduledTask } from "./tasks";
import type { TelegramStatus } from "./telegram";

/** Result of adding an MCP server; OAuth servers return a URL to open. */
export type AddMcpResult =
  | { id: string; state: "ready" }
  | { id: string; state: "authenticating"; authUrl: string };

/**
 * The callable methods the Think assistant exposes over its WebSocket.
 *
 * The server's `Assistant` class implements this interface, so a change to a
 * signature breaks the build on both sides instead of at runtime.
 */
export interface AssistantRpc {
  /**
   * Conversations with at least one message, newest first, `CHAT_PAGE_SIZE`
   * at a time: no cursor for the first page, then the `next` of the one
   * before. Archived chats are left out, or listed alone when `archived` is
   * true; pinned ones come apart, with the main list's first page.
   * Switching between them never interrupts a reply: each runs in
   * its own agent.
   */
  listChatPage(cursor?: string | null, archived?: boolean): Promise<ChatPage>;
  /**
   * Every conversation not archived, newest first, in one list. Kept for iOS builds
   * from before paging; new clients use `listChatPage`.
   */
  listChats(): Promise<ChatSummary[]>;
  /**
   * The chat to open on start: the one last used if that was within the
   * hour, otherwise the main chat.
   */
  currentChat(): Promise<string>;
  /**
   * Creates an empty chat, for one subject apart from the main chat, and
   * returns its id, for `chatSocketPath`.
   */
  newChat(): Promise<string>;
  /**
   * Marks a chat as the one in use (see `currentChat`). Returns every
   * chat, as older iOS builds expect; new clients ignore it.
   */
  openChat(id: string): Promise<ChatSummary[]>;
  /**
   * Deletes a chat, stopping a reply that is still running in it. Returns
   * every chat left, as older iOS builds expect; new clients ignore it.
   */
  deleteChat(id: string): Promise<ChatSummary[]>;
  /**
   * Moves a chat to the archive (`archived` true) or back. It keeps its
   * messages; sending in it again brings it back on its own. Archiving the
   * chat in use makes `currentChat` the main one, which can't be archived.
   */
  archiveChat(id: string, archived: boolean): Promise<void>;
  /** Gives a chat the user's own title, which the model then leaves alone. */
  renameChat(id: string, title: string): Promise<void>;
  /**
   * Pins a chat to the top of the list (or unpins it), and/or archives it
   * like `archiveChat`. An archived chat is unpinned.
   */
  updateChat(id: string, changes: ChatChanges): Promise<void>;
  /**
   * Conversations whose title or text contains `query` (case-insensitive),
   * newest first, each with a `snippet` around the match. Archived chats
   * are included, with `archived` set.
   */
  searchChats(query: string): Promise<ChatSummary[]>;
  /** Scheduled tasks, active ones by next run, then paused ones. */
  listTasks(): Promise<ScheduledTask[]>;
  pauseTask(id: string): Promise<ScheduledTask[]>;
  resumeTask(id: string): Promise<ScheduledTask[]>;
  deleteTask(id: string): Promise<ScheduledTask[]>;
  getSettings(): Promise<PublicSettings>;
  updateSettings(patch: SettingsPatch): Promise<PublicSettings>;
  addMcp(name: string, url: string): Promise<AddMcpResult>;
  removeMcp(id: string): Promise<void>;
  /** One-tap apps (Gmail, Notion, …) and whether each is connected. */
  listApps(): Promise<AppsStatus>;
  /** A sign-in page to open for the app; listApps shows it once done. */
  connectApp(slug: string): Promise<{ url: string }>;
  disconnectApp(slug: string): Promise<AppsStatus>;
  /** What the assistant remembers about the user, oldest first. */
  listMemories(): Promise<MemoryItem[]>;
  /** Edits memory `id`, or adds one when `id` is null. */
  saveMemory(id: number | null, content: string): Promise<MemoryItem[]>;
  deleteMemory(id: number): Promise<MemoryItem[]>;
  /**
   * Deletes everything the account holds: chats, memories, skills,
   * settings, scheduled tasks, connectors, Telegram bot, email address and
   * knowledge base. The client signs out afterwards.
   */
  deleteAccount(): Promise<void>;
  /** The user's skills, by name. */
  listSkills(): Promise<Skill[]>;
  /** Adds a skill, or replaces the one with the same name. */
  saveSkill(skill: Skill): Promise<Skill[]>;
  deleteSkill(name: string): Promise<Skill[]>;
  getTelegramStatus(): Promise<TelegramStatus>;
  connectTelegram(token: string): Promise<TelegramStatus>;
  newTelegramClaimLink(): Promise<TelegramStatus>;
  disconnectTelegram(): Promise<TelegramStatus>;
  getEmailStatus(): Promise<EmailStatus>;
  setEmailAlias(alias: string): Promise<EmailStatus>;
  updateEmailPolicy(policy: EmailPolicy): Promise<EmailStatus>;
  /**
   * Received mail, newest first, `INBOX_PAGE_SIZE` from `offset`, with the
   * unread count for the badge.
   */
  listInbox(archived: boolean, offset: number): Promise<InboxPage>;
  /** One email, marked read; null if it was never there. */
  openEmail(id: number): Promise<EmailDetail | null>;
  archiveEmail(id: number, archived: boolean): Promise<void>;
  /** Marks every email read, archived ones too, clearing the badge. */
  markAllEmailsRead(): Promise<void>;
  /**
   * Starts a new chat in which the assistant reads the email and says what
   * it is and what to do; returns the chat's id, now the one in use.
   */
  askAboutEmail(id: number): Promise<string>;
  /** Stories for the followed topics, newest finds first; null: from the top. */
  listFeed(cursor: number | null): Promise<FeedPage>;
  getFeedStatus(): Promise<FeedStatus>;
  /** Changes the followed topics or the guidance; new topics are searched at once. */
  updateFeed(patch: FeedPatch): Promise<FeedStatus>;
  /** Looks for new stories now rather than at the next quiet moment. */
  refreshFeed(): Promise<FeedStatus>;
  /** The user has the feed open: clears the dot and keeps refreshes coming. */
  markFeedSeen(): Promise<void>;
  /** Teaches the feed what to pick; a hidden story is gone from the list. */
  rateFeedItem(id: number, rating: FeedRating): Promise<void>;
  /** Starts a new chat about a story; returns the chat's id, now in use. */
  askAboutFeedItem(id: number): Promise<string>;
  /** Topics to offer, from what the assistant knows of the user; maybe none. */
  suggestFeedTopics(): Promise<string[]>;
  /** Saves a phone's APNs token so reminders and mail reach it when the app is closed. */
  registerPushDevice(device: PushDevice): Promise<PushStatus>;
  /** The VAPID public key browsers subscribe with; null when Web Push is off. */
  getWebPushKey(): Promise<string | null>;
  /** Saves a browser's Web Push subscription, the web app's counterpart of registerPushDevice. */
  registerWebPush(subscription: WebPushSubscription): Promise<PushStatus>;
  /** Deep Research runs still going, oldest first. */
  listResearch(): Promise<ResearchJob[]>;
  /**
   * Whether the Cot browser extension is linked, so chats can use the
   * user's browser. `browser` events keep it current afterwards.
   */
  getBrowserStatus(): Promise<BrowserLinkStatus>;
}

/** A message as the chat protocol carries it (the AI SDK's `UIMessage`). */
export type ChatMessageJson = {
  id: string;
  role: "system" | "user" | "assistant";
  parts: unknown[];
  metadata?: unknown;
};

/**
 * The callables of one chat's own agent (the socket at `chatSocketPath`),
 * beside the chat protocol, which sends, regenerates and stops replies.
 */
export interface ChatRpc {
  /**
   * Replaces the user message `messageId` with one saying `text` (its
   * attachments kept, or only those `keepFiles` lists, as in
   * `editedParts`), dropping everything after it from the conversation, and
   * returns the replacement. Send a `regenerate-message` request next to
   * answer it.
   */
  editMessage(
    messageId: string,
    text: string,
    keepFiles?: number[]
  ): Promise<ChatMessageJson>;
  /** The shown messages that have other versions (edits, regenerations). */
  listVersions(): Promise<MessageVersions>;
  /**
   * Shows the version of `messageId` that is `delta` steps away (-1 the
   * older, 1 the newer), with the conversation that followed it.
   */
  showVersion(messageId: string, delta: number): Promise<void>;
  /** The model this chat runs on instead of Settings', or null. */
  getChatModel(): Promise<ChatModel | null>;
  /** Runs this chat on another model; null goes back to Settings'. */
  setChatModel(model: ChatModel | null): Promise<void>;
  /**
   * Carries on the last reply when the model stopped at its length limit
   * (`replyTruncated`): a new reply follows it, streamed like any other.
   * Refused while a reply is running.
   */
  continueReply(): Promise<void>;
  /**
   * Takes back the reply in progress if it hasn't said anything or used a
   * tool yet, so that it and the messages sent since can be answered
   * together. Otherwise the reply ends after the tools it is running, or
   * when it's done talking, and the messages go on from there. Returns
   * whether it was withdrawn, once it is gone from the transcript. Wait for that and for the turn to
   * end, drop what's shown of the reply (`withoutWithdrawn`), then send
   * those messages (`takeBatch`). The caller isn't sent the new transcript:
   * it could arrive after those messages and undo them.
   */
  withdrawReply(): Promise<boolean>;
  /**
   * The messages `withdrawReply` was called for were removed before they
   * were sent, so the reply is to finish its work after all.
   */
  finishReply(): Promise<void>;
}

/** Messages the server pushes to connected clients outside the chat stream. */
export type ServerEvent =
  /** `path` (chatPath) opens the task's reply, when there is one. */
  | { type: "reminder"; description: string; timestamp: string; path?: string }
  /** A Deep Research run ended; its report (or error) is now in the chat at `path`. */
  | {
      type: "research";
      topic: string;
      ok: boolean;
      timestamp: string;
      path?: string;
    }
  /** The running Deep Research runs changed: one started, was checked or ended. */
  | { type: "research-jobs"; jobs: ResearchJob[] }
  /** The browser extension linked or unlinked (`getBrowserStatus`). */
  | { type: "browser"; status: BrowserLinkStatus }
  /** Mail was read or (un)archived on some client; the badge's new count. */
  | { type: "inbox"; unread: number }
  /** The feed started or finished refreshing, was seen or was changed. */
  | { type: "feed"; status: FeedStatus }
  | {
      type: "email";
      /** Opens it with `openEmail`; `inboxPath(id)` on the web. */
      id: number;
      /** Unread mail outside the archive, this one included. */
      unread: number;
      from: string;
      subject: string;
      /** False for mail from a stranger. */
      trusted: boolean;
      /** Set once the assistant has read the mail; absent if it couldn't. */
      category?: EmailCategory;
      summary?: string;
      timestamp: string;
    };
