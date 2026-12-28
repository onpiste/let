import {
  Think,
  type ChatResponseResult,
  type ChunkContext,
  type ToolCallContext,
  type ToolCallDecision,
  type TurnConfig,
  type TurnContext
} from "@cloudflare/think";
import {
  callable,
  getCurrentAgent,
  type Connection,
  type ConnectionContext
} from "agents";
import type { LanguageModel, ToolSet, UIMessage } from "ai";

import {
  DEFAULT_SETTINGS,
  pageAskOf,
  replyTruncated,
  turnRequestOf,
  type ChatModel,
  type ChatRpc
} from "@runlet/shared";

import { linkConnected } from "../../browser-link/connected";
import { log } from "../../log/logger";
import { cannedReply } from "./canned-reply";
import { ChatModelStore, withChatModel } from "./chat-model";
import type { ChatServices, TurnSetup } from "./chat-services";
import { chatServicesOf, freshServices } from "./chat-services-stub";
import { editTarget } from "./edit-message";
import { stampCreatedAt } from "./history";
import {
  listVersions,
  type MessageOpsHost,
  showVersion,
  withdrawReply
} from "./message-ops";
import { modelFor, withWorkersAIFallback } from "./model";
import { PAGE_ASK_HINT } from "./page-ask";
import { turnMessages } from "./recent-messages";
import { ReplyWithdrawal } from "./reply-withdrawal";
import { replyText, scheduledTaskOf } from "./scheduled-turn";
import { turnInstructions } from "./system-prompt";
import { localTools } from "./tools";
import { unansweredQuestion } from "./tools/ask-user";
import { turnFailure } from "./turn-errors";
import { turnTools } from "./turn-tools";

/**
 * One conversation. Each chat is its own agent, a facet of the user's
 * `Assistant` with its own SQLite, so turns in different chats run side by
 * side and a reply keeps going (and recovers after a restart) while the
 * client shows another chat. Think runs the loop and stores the messages.
 *
 * The user's state stays in the assistant: before each turn the chat fetches
 * its settings, prompt and MCP tools (`ChatServices.turn`), its tools call
 * back for memory, reminders, saved chats, Gemini and the inbox, and after
 * each turn it reports its messages for the history list and search.
 *
 * Only reachable through the signed-in owner's assistant (http/router.ts and
 * `Assistant.onBeforeSubAgent`).
 */
export class Chat extends Think<Env> implements ChatRpc {
  /** The latest turn's setup; tools read settings from it at call time. */
  private setup: TurnSetup | null = null;

  /** Whether the turn in progress came from Telegram. */
  private messengerTurn = false;

  /** A turn is running; the transcript isn't to be rewritten under it. */
  private turnRunning = false;

  private readonly withdrawal = new ReplyWithdrawal();

  private readonly chatModel = new ChatModelStore(this);

  /** The owning assistant's name (`google:<sub>`). */
  private get ownerName() {
    const owner = this.parentPath[0];
    if (!owner) throw new Error("A chat runs under an assistant.");
    return owner.name;
  }

  private get services(): ChatServices {
    return chatServicesOf(this.env, this.ownerName, this.name);
  }

  private get settings() {
    return this.setup?.settings ?? DEFAULT_SETTINGS;
  }

  override messageMetadata = stampCreatedAt;

  override getModel(): string | LanguageModel {
    return modelFor(this.settings);
  }

  /**
   * A Workers AI id gets the capacity fallback chain. Each leg still goes
   * through Think's own provider, which keeps session affinity.
   */
  override resolveModel(
    model: string | LanguageModel = this.getModel()
  ): LanguageModel {
    if (typeof model !== "string" || !model.startsWith("@cf/")) {
      return super.resolveModel(model);
    }
    return withWorkersAIFallback(model, (id) => super.resolveModel(id));
  }

  override getSystemPrompt() {
    return this.setup?.instructions ?? "";
  }

  override repairInterruptedToolPart(part: UIMessage["parts"][number]) {
    return unansweredQuestion(part) ?? super.repairInterruptedToolPart(part);
  }

  // The sandbox is per user, shared by every chat.
  override getTools(): ToolSet {
    return localTools({
      env: this.env,
      owner: this.ownerName,
      sandbox: this.env.SANDBOX.getByName(this.ownerName),
      approvalMode: () => this.settings.approvalMode
    });
  }

  override async beforeTurn(ctx: TurnContext): Promise<TurnConfig | void> {
    // Continuations and recoveries finish a turn that was already counted.
    const newTurn =
      ctx.trigger !== undefined &&
      !ctx.continuation &&
      !ctx.trigger.startsWith("recovery");
    this.messengerTurn = Boolean(ctx.messenger);
    // Nobody watches a scheduled task's turn, just as with Telegram.
    const scheduled = scheduledTaskOf(this.messages) !== null;
    const unattended = Boolean(ctx.messenger) || scheduled;
    // The reply that takes a withdrawn one's place was counted with it.
    const counted = this.withdrawal.begin(
      ctx.requestId,
      newTurn && ctx.trigger === "ws-chat" && !pageAskOf(this.messages)
    );
    // Stopped before it streamed anything, a turn reaches no other hook.
    ctx.abortSignal?.addEventListener("abort", () =>
      this.withdrawal.ended(ctx.requestId)
    );
    // The user's own browser counts while the Runlet extension is connected.
    // Asked alongside the turn setup: each is a round trip to another
    // Durable Object, and both come before the model's first token.
    const link = this.env.BROWSER_LINK.getByName(this.ownerName);
    const [base, linked] = await Promise.all([
      this.services.turn(newTurn && !counted, unattended, scheduled),
      linkConnected(link, this.name)
    ]);
    // A model for this answer only ("Regenerate with…"), else the chat's
    // own if the user picked one for it.
    const request = turnRequestOf(ctx.body);
    const setup = {
      ...base,
      settings: withChatModel(
        base.settings,
        request.model ?? this.chatModel.get()
      )
    };
    this.setup = setup;
    this.turnRunning = true;
    if (setup.refusal) {
      return { model: cannedReply(setup.refusal), activeTools: [] };
    }
    this.withdrawal.admit(ctx.requestId);
    // A page question (the extension's Ask mode) is answered from the page
    // text it carries, in one reply: no tools, so no steps or approvals.
    if (pageAskOf(this.messages)) {
      return {
        model: modelFor(setup.settings),
        instructions: `${setup.instructions}\n\n${PAGE_ASK_HINT}`,
        activeTools: [],
        messages: turnMessages(this.messages, ctx.messages, setup.main)
      };
    }
    const { tools, activeTools } = turnTools({
      services: freshServices(() => this.services),
      setup,
      browser: linked ? link : null,
      messenger: Boolean(ctx.messenger),
      unattended,
      approvalMode: () => this.settings.approvalMode,
      builtIn: Object.keys(ctx.tools)
    });
    return {
      model: modelFor(setup.settings),
      instructions: turnInstructions(setup.instructions, {
        scheduled,
        continuing: request.continueReply && ctx.continuation
      }),
      tools,
      activeTools,
      // Never a scheduled task or Telegram: they'd report half a result.
      stopWhen: () =>
        !unattended && this.withdrawal.yields((id) => !!this.getConnection(id)),
      messages: turnMessages(this.messages, ctx.messages, setup.main)
    };
  }

  override onChunk({ chunk }: ChunkContext) {
    this.withdrawal.onChunk(chunk);
  }

  override beforeToolCall(ctx: ToolCallContext): ToolCallDecision | void {
    // A call that was already on its way when the reply was withdrawn.
    if (this.withdrawal.isWithdrawn(ctx.requestId)) {
      return { action: "block", reason: "The reply was withdrawn." };
    }
    // The tool may run before its chunk reaches onChunk.
    this.withdrawal.answered();
  }

  /** Every client opens a chat through its socket, whatever led there. */
  override async onConnect(connection: Connection, ctx: ConnectionContext) {
    await super.onConnect(connection, ctx);
    await this.tell("history", () => this.services.seen());
  }

  override async onChatResponse(result: ChatResponseResult) {
    this.turnRunning = false;
    this.withdrawal.ended(result.requestId);
    // Not a reply to file or title the chat by; withdrawReply cleans up.
    if (this.withdrawal.isWithdrawn(result.requestId)) return;
    await this.report(true);
    // Errors are told in onChatError, which also sees those with no reply.
    const task = scheduledTaskOf(this.messages);
    if (task !== null && result.status !== "error") {
      await this.services.taskDone(
        task,
        replyText(result.message) || null,
        result.message.id
      );
    }
  }

  /**
   * Think's messenger delivery posts nothing when a turn fails (it only
   * apologizes for failures on its own side), so a Telegram message would
   * get no answer at all. Tell the owner there, with the reason.
   */
  override onChatError(error: unknown) {
    this.turnRunning = false;
    error = turnFailure(error, this.name);
    const reason = error instanceof Error ? error.message : String(error);
    if (this.messengerTurn) {
      void this.tell("messenger", () =>
        this.services.messengerFailed(
          `Sorry, I couldn't answer that: ${reason}`
        )
      );
    }
    const task = scheduledTaskOf(this.messages);
    // The owner still hears of the task, with why it couldn't run.
    if (task !== null) {
      void this.tell("task", () =>
        this.services.taskDone(task, `Sorry, I couldn't do it: ${reason}`)
      );
    }
    return error;
  }

  /** Tells whoever waits on the failed turn; a failure there is only logged. */
  private async tell(who: string, send: () => Promise<unknown>) {
    try {
      await send();
    } catch (notifyError) {
      log
        .with({ chatId: this.name })
        .error("chat", `Telling the ${who} failed`, notifyError);
    }
  }

  private async report(turnEnded: boolean) {
    // A client connected to this chat watched the reply arrive.
    const watched = [...this.getConnections()].length > 0;
    await this.services.saved(await this.getMessages(), turnEnded, watched);
  }

  // ── Callables (ChatRpc) ─────────────────────────────────────────────

  @callable()
  async editMessage(messageId: string, text: string, keepFiles?: number[]) {
    const { parentId, message } = editTarget(
      await this.getMessages(),
      messageId,
      text,
      keepFiles
    );
    await this.addMessages([message], { parentId });
    return message;
  }

  @callable()
  async listVersions() {
    return listVersions(this.ops);
  }

  @callable()
  async showVersion(messageId: string, delta: number) {
    this.notWhileRunning();
    await showVersion(this.ops, messageId, delta);
    await this.report(false);
  }

  @callable()
  async getChatModel() {
    return this.chatModel.get();
  }

  @callable()
  async setChatModel(model: ChatModel | null) {
    this.chatModel.set(model);
  }

  @callable()
  async continueReply() {
    this.notWhileRunning();
    if (!replyTruncated(this.messages.at(-1) ?? {})) {
      throw new Error("Only a reply cut off at its length limit can go on.");
    }
    // Not awaited: the new reply streams to every client like any other.
    void this.continueLastTurn({ continueReply: true }).catch(
      (error: unknown) => {
        log.with({ chatId: this.name }).error("chat", "Continue failed", error);
      }
    );
  }

  @callable()
  async withdrawReply() {
    const withdrawn = await withdrawReply(this.ops, this.withdrawal, {
      caller: getCurrentAgent().connection?.id,
      cancel: (id) => this.cancelChat(id, "Withdrawn"),
      settled: (timeout) => this.waitUntilStable({ timeout })
    });
    if (withdrawn) {
      this.turnRunning = false;
      await this.report(true);
    }
    return withdrawn;
  }

  @callable()
  async finishReply() {
    this.withdrawal.stopWaiting(getCurrentAgent().connection?.id);
  }

  /** This chat for message-ops.ts, with Think's protected methods it uses. */
  private get ops(): MessageOpsHost {
    return {
      name: this.name,
      messages: this.messages,
      sql: this.sql.bind(this),
      session: this.session,
      addMessages: this.addMessages.bind(this),
      broadcast: (message, except) => this.broadcast(message, except),
      syncMessagesFromStorage: () => this.syncMessagesFromStorage()
    };
  }

  private notWhileRunning() {
    if (this.turnRunning) {
      throw new Error("Wait for the reply to finish first.");
    }
  }

  // ── RPC from the assistant ──────────────────────────────────────────

  /** Loads a conversation saved before chats were separate agents. */
  async importMessages(messages: UIMessage[]) {
    await this.clearMessages();
    await this.addMessages(messages);
  }

  /**
   * Starts a turn with a message the assistant wrote for the user (a
   * scheduled task, or "Ask Runlet" about an email), queued behind any reply
   * in progress. Returns once it is queued, so the caller doesn't wait.
   */
  async startTurn(message: UIMessage) {
    await this.submitMessages([message]);
  }

  /** Adds a message (a Deep Research report) without starting a turn. */
  async addReport(message: UIMessage) {
    await this.addMessages([message]);
    await this.report(false);
  }
}
