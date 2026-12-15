import {
  Think,
  type ChatResponseResult,
  type TurnConfig,
  type TurnContext
} from "@cloudflare/think";
import { callable } from "agents";
import type { LanguageModel, ToolSet, UIMessage } from "ai";

import {
  CONTINUE_HINT,
  DEFAULT_SETTINGS,
  pageAskOf,
  replyTruncated,
  turnRequestOf,
  type ChatModel,
  type ChatRpc
} from "@cot/shared";

import { browserTools } from "../../browser-link/tools";
import { log } from "../../log/logger";
import { cannedReply } from "./canned-reply";
import { ChatModelStore, withChatModel } from "./chat-model";
import type { ChatServices, TurnSetup } from "./chat-services";
import { editTarget } from "./edit-message";
import { stampCreatedAt } from "./history";
import { listVersions, type MessageOpsHost, showVersion } from "./message-ops";
import { modelFor, withWorkersAIFallback } from "./model";
import { OUT_OF_CAPACITY_MESSAGE, outOfCapacity } from "./model-fallback";
import { PAGE_ASK_HINT } from "./page-ask";
import { withReplyContext } from "./reply-context";
import {
  replyText,
  SCHEDULED_TURN_HINT,
  scheduledTaskOf
} from "./scheduled-turn";
import {
  artifactTools,
  assistantTools,
  localTools,
  NEEDS_APPROVAL
} from "./tools";
import { unansweredQuestion } from "./tools/ask-user";
import { mcpTools } from "./tools/mcp";
import { RESET_BY_DEPLOY_MESSAGE, resetByDeploy } from "./turn-errors";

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

  private readonly chatModel = new ChatModelStore(this);

  /** The owning assistant's name (`google:<sub>`). */
  private get ownerName() {
    const owner = this.parentPath[0];
    if (!owner) throw new Error("A chat runs under an assistant.");
    return owner.name;
  }

  private get services(): ChatServices {
    const owner = this.env.Assistant.getByName(this.ownerName);
    // The RPC stub of an RpcTarget behaves like the class itself; TS can't
    // map its recursive JSON types through Rpc.Stub, so it is typed as one.
    return (
      owner as unknown as { chatServices(id: string): ChatServices }
    ).chatServices(this.name);
  }

  /**
   * The services for tools, which run later in the turn: each call takes a
   * fresh stub, so none depends on one an earlier call may have released.
   */
  private get toolServices(): ChatServices {
    // Every property the tools read is a ChatServices method.
    return new Proxy({} as ChatServices, {
      get:
        (_, method: keyof ChatServices) =>
        (...args: unknown[]) =>
          (this.services[method] as (...a: unknown[]) => unknown)(...args)
    });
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
    return withWorkersAIFallback(model, (id) => {
      const leg = super.resolveModel(id);
      if (typeof leg === "string" || leg.specificationVersion !== "v4") {
        throw new Error(`Unexpected model for ${id}`);
      }
      return leg;
    });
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
    // The user's own browser counts while the Cot extension is connected.
    // Asked alongside the turn setup: each is a round trip to another
    // Durable Object, and both come before the model's first token.
    const link = this.env.BROWSER_LINK.getByName(this.ownerName);
    const [base, linked] = await Promise.all([
      this.services.turn(newTurn, unattended, scheduled),
      link.status().then(
        (status) => status.connected,
        (error: unknown) => {
          // The turn goes on without the browser tools.
          log
            .with({ chatId: this.name })
            .warn("chat", "Browser link status failed", {
              error: String(error)
            });
          return false;
        }
      )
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
    // A page question (the extension's Ask mode) is answered from the page
    // text it carries, in one reply: no tools, so no steps or approvals.
    if (pageAskOf(this.messages)) {
      return {
        model: modelFor(setup.settings),
        instructions: `${setup.instructions}\n\n${PAGE_ASK_HINT}`,
        activeTools: [],
        messages: withReplyContext(this.messages, ctx.messages)
      };
    }
    const services = this.toolServices;
    const browser = linked
      ? browserTools(link, () => this.settings.approvalMode)
      : {};
    const tools = {
      ...assistantTools(services, setup),
      ...mcpTools(services, setup.mcp, {
        approvalMode: () => this.settings.approvalMode,
        unattended
      }),
      // Telegram can't show an artifact, so it gets the file as well.
      ...artifactTools(
        ctx.messenger
          ? (artifact) => services.sendArtifact(artifact)
          : undefined
      ),
      ...browser
    };
    // Telegram has no approval buttons and a scheduled turn nobody to press
    // them, so those tools are withheld there.
    const activeTools = unattended
      ? [...Object.keys(ctx.tools), ...Object.keys(tools)].filter(
          (name) => !NEEDS_APPROVAL.has(name)
        )
      : undefined;
    return {
      model: modelFor(setup.settings),
      instructions: scheduled
        ? `${setup.instructions}\n\n${SCHEDULED_TURN_HINT}`
        : request.continueReply && ctx.continuation
          ? `${setup.instructions}\n\n${CONTINUE_HINT}`
          : setup.instructions,
      tools,
      activeTools,
      messages: withReplyContext(this.messages, ctx.messages)
    };
  }

  override async onChatResponse(result: ChatResponseResult) {
    this.turnRunning = false;
    await this.report(true);
    // Errors are told in onChatError, which also sees those with no reply.
    const task = scheduledTaskOf(this.messages);
    if (task !== null && result.status !== "error") {
      await this.services.taskDone(task, replyText(result.message) || null);
    }
  }

  /**
   * Think's messenger delivery posts nothing when a turn fails (it only
   * apologizes for failures on its own side), so a Telegram message would
   * get no answer at all. Tell the owner there, with the reason.
   */
  override onChatError(error: unknown) {
    this.turnRunning = false;
    // Every model being busy is expected now and then, and not ours to fix:
    // a warning, not an error issue, and a reply the user can act on.
    if (outOfCapacity(error)) {
      log.with({ chatId: this.name }).warn("chat", "Models out of capacity", {
        error: String(error)
      });
      error = new Error(OUT_OF_CAPACITY_MESSAGE);
    } else if (resetByDeploy(error)) {
      // A deploy reset the Durable Object mid-turn: expected, not a bug.
      log.with({ chatId: this.name }).warn("chat", "Turn cut off by deploy", {
        error: String(error)
      });
      error = new Error(RESET_BY_DEPLOY_MESSAGE);
    } else {
      log.with({ chatId: this.name }).error("chat", "Turn failed", error);
    }
    if (this.messengerTurn) void this.tellMessenger(error);
    const task = scheduledTaskOf(this.messages);
    if (task !== null) void this.tellTaskFailed(task, error);
    return error;
  }

  /** The owner still hears of the task, with why it couldn't run. */
  private async tellTaskFailed(task: string, error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    try {
      await this.services.taskDone(task, `Sorry, I couldn't do it: ${reason}`);
    } catch (notifyError) {
      log
        .with({ chatId: this.name })
        .error("chat", "Telling the task failed", notifyError);
    }
  }

  private async tellMessenger(error: unknown) {
    const reason = error instanceof Error ? error.message : String(error);
    try {
      await this.services.messengerFailed(
        `Sorry, I couldn't answer that: ${reason}`
      );
    } catch (notifyError) {
      log
        .with({ chatId: this.name })
        .error("chat", "Telling the messenger failed", notifyError);
    }
  }

  private async report(turnEnded: boolean) {
    await this.services.saved(await this.getMessages(), turnEnded);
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

  /** This chat for message-ops.ts, with Think's protected methods it uses. */
  private get ops(): MessageOpsHost {
    return {
      name: this.name,
      messages: this.messages,
      sql: this.sql.bind(this),
      session: this.session,
      addMessages: this.addMessages.bind(this),
      broadcast: (message) => this.broadcast(message),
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
   * scheduled task, or "Ask Cot" about an email), queued behind any reply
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
