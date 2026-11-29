/**
 * MessageManager - Manages conversation history for agents
 *
 * This version uses native message types instead of LangChain.
 */

import {
  filterExternalContent,
  wrapUserRequest
} from "@src/background/agent/messages/utils";
import {
  MessageHistory,
  MessageMetadata
} from "@src/background/agent/messages/views";

import { createLogger } from "@cot/extension-logger";

import {
  createAIMessage,
  createHumanMessage,
  createToolMessage,
  type HumanMessage,
  type Message,
  type SystemMessage,
  type ToolCallMessage
} from "./types";

const logger = createLogger("MessageManager");

export class MessageManagerSettings {
  maxInputTokens = 128000;
  estimatedCharactersPerToken = 3;
  imageTokens = 800;
  includeAttributes: string[] = [];
  messageContext?: string;
  sensitiveData?: Record<string, string>;
  availableFilePaths?: string[];

  constructor(
    options: {
      maxInputTokens?: number;
      estimatedCharactersPerToken?: number;
      imageTokens?: number;
      includeAttributes?: string[];
      messageContext?: string;
      sensitiveData?: Record<string, string>;
      availableFilePaths?: string[];
    } = {}
  ) {
    if (options.maxInputTokens !== undefined) {
      this.maxInputTokens = options.maxInputTokens;
    }
    if (options.estimatedCharactersPerToken !== undefined) {
      this.estimatedCharactersPerToken = options.estimatedCharactersPerToken;
    }
    if (options.imageTokens !== undefined) {
      this.imageTokens = options.imageTokens;
    }
    if (options.includeAttributes !== undefined) {
      this.includeAttributes = options.includeAttributes;
    }
    if (options.messageContext !== undefined) {
      this.messageContext = options.messageContext;
    }
    if (options.sensitiveData !== undefined) {
      this.sensitiveData = options.sensitiveData;
    }
    if (options.availableFilePaths !== undefined) {
      this.availableFilePaths = options.availableFilePaths;
    }
  }
}

export default class MessageManager {
  private history: MessageHistory;
  private toolId: number;
  private settings: MessageManagerSettings;
  private replayContext: string | null = null;

  constructor(settings: MessageManagerSettings = new MessageManagerSettings()) {
    this.settings = settings;
    this.history = new MessageHistory();
    this.toolId = 1;
  }

  /**
   * Set replay context from historical execution
   * This context will be injected into task messages to guide the LLM
   * @param context - The summarized history context
   */
  public setReplayContext(context: string): void {
    this.replayContext = context;
  }

  /**
   * Get the current replay context
   * @returns The replay context or null if not set
   */
  public getReplayContext(): string | null {
    return this.replayContext;
  }

  /**
   * Clear the replay context
   */
  public clearReplayContext(): void {
    this.replayContext = null;
  }

  public initTaskMessages(
    systemMessage: SystemMessage,
    task: string,
    messageContext?: string
  ): void {
    // Add system message
    this.addMessageWithTokens(systemMessage, "init");

    // Add context message if provided
    if (messageContext && messageContext.length > 0) {
      const contextMessage = createHumanMessage(
        `Context for the task: ${messageContext}`
      );
      this.addMessageWithTokens(contextMessage, "init");
    }

    // Add replay context if this is a replay execution
    if (this.replayContext && this.replayContext.length > 0) {
      const replayMessage = createHumanMessage(
        `This is a replay of a previous task execution. Use the following historical context as guidance:\n\n${this.replayContext}`
      );
      this.addMessageWithTokens(replayMessage, "init");
    }
    // Add task instructions
    const taskMessage = MessageManager.taskInstructions(task);
    this.addMessageWithTokens(taskMessage, "init");

    // Add sensitive data info if sensitive data is provided
    if (this.settings.sensitiveData) {
      const info = `Here are placeholders for sensitive data: ${Object.keys(this.settings.sensitiveData)}`;
      const infoMessage = createHumanMessage(
        `${info}\nTo use them, write <secret>the placeholder name</secret>`
      );
      this.addMessageWithTokens(infoMessage, "init");
    }

    // Add example output
    const placeholderMessage = createHumanMessage("Example output:");
    this.addMessageWithTokens(placeholderMessage, "init");

    const toolCallId = this.nextToolId();
    const toolCalls: ToolCallMessage[] = [
      {
        id: String(toolCallId),
        type: "function",
        function: {
          name: "AgentOutput",
          arguments: JSON.stringify({
            current_state: {
              evaluation_previous_goal:
                `Success - I successfully clicked on the 'Apple' link from the Google Search results page, 
              which directed me to the 'Apple' company homepage. This is a good start toward finding 
              the best place to buy a new iPhone as the Apple website often list iPhones for sale.`.trim(),
              memory:
                `I searched for 'iPhone retailers' on Google. From the Google Search results page, 
              I used the 'click_element' tool to click on a element labelled 'Best Buy' but calling 
              the tool did not direct me to a new page. I then used the 'click_element' tool to click 
              on a element labelled 'Apple' which redirected me to the 'Apple' company homepage. 
              Currently at step 3/15.`.trim(),
              next_goal:
                `Looking at reported structure of the current page, I can see the item '[127]<h3 iPhone/>' 
              in the content. I think this button will lead to more information and potentially prices 
              for iPhones. I'll click on the link to 'iPhone' at index [127] using the 'click_element' 
              tool and hope to see prices on the next page.`.trim()
            },
            action: [{ click_element: { index: 127 } }]
          })
        }
      }
    ];

    const exampleToolCall = createAIMessage("", toolCalls);
    this.addMessageWithTokens(exampleToolCall, "init");
    this.addToolMessage("Browser started", toolCallId, "init");

    // Add history start marker
    const historyStartMessage = createHumanMessage(
      "[Your task history memory starts here]"
    );
    this.addMessageWithTokens(historyStartMessage);

    // Add available file paths if provided
    if (
      this.settings.availableFilePaths &&
      this.settings.availableFilePaths.length > 0
    ) {
      const filepathsMsg = createHumanMessage(
        `Here are file paths you can use: ${this.settings.availableFilePaths}`
      );
      this.addMessageWithTokens(filepathsMsg, "init");
    }
  }

  public nextToolId(): number {
    const id = this.toolId;
    this.toolId += 1;
    return id;
  }

  /**
   * Create the task instructions
   * @param task - The raw description of the task
   * @returns A HumanMessage object containing the task instructions
   */
  private static taskInstructions(task: string): HumanMessage {
    logger.info("taskInstructions", task);
    const cleanedTask = filterExternalContent(task);
    const content = `Your ultimate task is: """${cleanedTask}""". If you achieved your ultimate task, stop everything and use the done action in the next step to complete the task. If not, continue as usual.`;
    const wrappedContent = wrapUserRequest(content, false);
    return createHumanMessage(wrappedContent);
  }

  /**
   * Returns the number of messages in the history
   * @returns The number of messages in the history
   */
  public length(): number {
    return this.history.messages.length;
  }

  /**
   * Adds a new task to execute, it will be executed based on the history
   * @param newTask - The raw description of the new task
   */
  public addNewTask(newTask: string): void {
    const cleanedTask = filterExternalContent(newTask);
    const content = `Your new ultimate task is: """${cleanedTask}""". This is a follow-up of the previous tasks. Make sure to take all of the previous context into account and finish your new ultimate task.`;
    const wrappedContent = wrapUserRequest(content, false);
    const msg = createHumanMessage(wrappedContent);
    this.addMessageWithTokens(msg);
  }

  /**
   * Adds a plan message to the history
   * @param plan - The raw description of the plan
   * @param position - The position to add the plan
   */
  public addPlan(plan?: string, position?: number): void {
    if (plan) {
      const cleanedPlan = filterExternalContent(plan, false);
      const msg = createAIMessage(`<plan>${cleanedPlan}</plan>`);
      this.addMessageWithTokens(msg, null, position);
    }
  }

  /**
   * Adds a state message to the history
   * @param stateMessage - The HumanMessage object containing the state
   */
  public addStateMessage(stateMessage: HumanMessage): void {
    this.addMessageWithTokens(stateMessage);
  }

  /**
   * Adds a model output message to the history
   * @param modelOutput - The model output
   */
  public addModelOutput(modelOutput: Record<string, unknown>): void {
    const toolCallId = this.nextToolId();
    const toolCalls: ToolCallMessage[] = [
      {
        id: String(toolCallId),
        type: "function",
        function: {
          name: "AgentOutput",
          arguments: JSON.stringify(modelOutput)
        }
      }
    ];

    const msg = createAIMessage("tool call", toolCalls);
    this.addMessageWithTokens(msg);

    // Need a placeholder for the tool response here to avoid errors sometimes
    // NOTE: in browser-use, it uses an empty string
    this.addToolMessage("tool call response", toolCallId);
  }

  /**
   * Removes the last state message from the history
   */
  public removeLastStateMessage(): void {
    this.history.removeLastStateMessage();
  }

  public getMessages(): Message[] {
    const messages = this.history.messages
      .filter((m) => {
        if (!m.message) {
          console.error(
            `[MessageManager] Filtering out message with undefined message property:`,
            m
          );
          return false;
        }
        return true;
      })
      .map((m) => m.message);

    let totalInputTokens = 0;
    logger.debug(`Messages in history: ${this.history.messages.length}:`);

    for (const m of this.history.messages) {
      totalInputTokens += m.metadata.tokens;
      if (m.message) {
        logger.debug(`${m.message.role} - Token count: ${m.metadata.tokens}`);
      } else {
        console.error(
          `[MessageManager] Found message with undefined message property:`,
          m
        );
        logger.debug(
          `Message with undefined message property - Token count: ${m.metadata.tokens}`
        );
      }
    }

    logger.debug(`Total input tokens: ${totalInputTokens}`);
    return messages;
  }

  /**
   * Adds a message to the history with the token count metadata
   * @param message - The Message object to add
   * @param messageType - The type of the message (optional)
   * @param position - The optional position to add the message, if not provided, the message will be added to the end of the history
   */
  public addMessageWithTokens(
    message: Message,
    messageType?: string | null,
    position?: number
  ): void {
    let filteredMessage = message;
    // filter out sensitive data if provided
    if (this.settings.sensitiveData) {
      filteredMessage = this._filterSensitiveData(message);
    }

    const tokenCount = this._countTokens(filteredMessage);
    const metadata: MessageMetadata = new MessageMetadata(
      tokenCount,
      messageType
    );
    this.history.addMessage(filteredMessage, metadata, position);
  }

  /**
   * Filters out sensitive data from the message
   * @param message - The Message object to filter
   * @returns The filtered Message object
   */
  private _filterSensitiveData(message: Message): Message {
    const replaceSensitive = (value: string): string => {
      let filteredValue = value;
      if (!this.settings.sensitiveData) {
        return filteredValue;
      }

      for (const [key, val] of Object.entries(this.settings.sensitiveData)) {
        // Skip empty values to match Python behavior
        if (!val) {
          continue;
        }
        filteredValue = filteredValue.replace(val, `<secret>${key}</secret>`);
      }
      return filteredValue;
    };

    // Create a copy of the message to avoid mutating the original
    const filteredMessage = { ...message };

    if (typeof filteredMessage.content === "string") {
      filteredMessage.content = replaceSensitive(filteredMessage.content);
    } else if (Array.isArray(filteredMessage.content)) {
      filteredMessage.content = filteredMessage.content.map((item) => {
        // Add null check to match Python's isinstance() behavior
        if (
          typeof item === "object" &&
          item !== null &&
          "text" in item &&
          typeof item.text === "string"
        ) {
          return { ...item, text: replaceSensitive(item.text) };
        }
        return item;
      });
    }

    return filteredMessage;
  }

  /**
   * Counts the tokens in the message
   * @param message - The Message object to count the tokens
   * @returns The number of tokens in the message
   */
  private _countTokens(message: Message): number {
    let tokens = 0;

    if (Array.isArray(message.content)) {
      for (const item of message.content) {
        if ("image_url" in item) {
          tokens += this.settings.imageTokens;
        } else if (
          typeof item === "object" &&
          item !== null &&
          "text" in item &&
          typeof item.text === "string"
        ) {
          tokens += this._countTextTokens(item.text);
        }
      }
    } else {
      let msg = message.content;
      // Check if it's an AIMessage with tool_calls
      if ("tool_calls" in message && message.tool_calls) {
        msg += JSON.stringify(message.tool_calls);
      }
      tokens += this._countTextTokens(msg);
    }

    return tokens;
  }

  /**
   * Counts the tokens in the text
   * Rough estimate, no tokenizer provided for now
   * @param text - The text to count the tokens
   * @returns The number of tokens in the text
   */
  private _countTextTokens(text: string): number {
    return Math.floor(text.length / this.settings.estimatedCharactersPerToken);
  }

  /**
   * Cuts the last message if the total tokens exceed the max input tokens
   *
   * Get current message list, potentially trimmed to max tokens
   */
  public cutMessages(): void {
    let diff = this.history.totalTokens - this.settings.maxInputTokens;
    if (diff <= 0) {
      return;
    }

    const lastMsg = this.history.messages[this.history.messages.length - 1];

    // if list with image remove image
    if (Array.isArray(lastMsg.message.content)) {
      let text = "";
      lastMsg.message.content = lastMsg.message.content.filter((item) => {
        if ("image_url" in item) {
          diff -= this.settings.imageTokens;
          lastMsg.metadata.tokens -= this.settings.imageTokens;
          this.history.totalTokens -= this.settings.imageTokens;
          logger.debug(
            `Removed image with ${this.settings.imageTokens} tokens - total tokens now: ${this.history.totalTokens}/${this.settings.maxInputTokens}`
          );
          return false;
        }
        if ("text" in item) {
          text += item.text;
        }
        return true;
      });
      lastMsg.message.content = text;
      this.history.messages[this.history.messages.length - 1] = lastMsg;
    }

    if (diff <= 0) {
      return;
    }

    // if still over, remove text from state message proportionally to the number of tokens needed with buffer
    // Calculate the proportion of content to remove
    const proportionToRemove = diff / lastMsg.metadata.tokens;
    if (proportionToRemove > 0.99) {
      throw new Error(
        `Max token limit reached - history is too long - reduce the system prompt or task. proportion_to_remove: ${proportionToRemove}`
      );
    }
    logger.debug(
      `Removing ${(proportionToRemove * 100).toFixed(2)}% of the last message (${(proportionToRemove * lastMsg.metadata.tokens).toFixed(2)} / ${lastMsg.metadata.tokens.toFixed(2)} tokens)`
    );

    const content = lastMsg.message.content;
    const charactersToRemove = Math.floor(content.length * proportionToRemove);
    const newContent = content.slice(0, -charactersToRemove);

    // remove tokens and old long message
    this.history.removeLastStateMessage();

    // new message with updated content
    const msg = createHumanMessage(newContent);
    this.addMessageWithTokens(msg);

    const finalMsg = this.history.messages[this.history.messages.length - 1];
    logger.debug(
      `Added message with ${finalMsg.metadata.tokens} tokens - total tokens now: ${this.history.totalTokens}/${this.settings.maxInputTokens} - total messages: ${this.history.messages.length}`
    );
  }

  /**
   * Adds a tool message to the history
   * @param content - The content of the tool message
   * @param toolCallId - The tool call id of the tool message, if not provided, a new tool call id will be generated
   * @param messageType - The type of the tool message
   */
  public addToolMessage(
    content: string,
    toolCallId?: number,
    messageType?: string | null
  ): void {
    const id = toolCallId ?? this.nextToolId();
    const msg = createToolMessage(content, String(id));
    this.addMessageWithTokens(msg, messageType);
  }
}
