/**
 * NavigatorAgent using OpenAI SDK with native tool calling
 *
 * This agent uses OpenAI's native function calling (tools) to execute browser actions.
 * Instead of sending the full action schema in every prompt, actions are registered
 * as tools and the LLM decides which tool to call.
 */

import { HistoryTreeProcessor } from "@src/background/browser/dom/history/service";
import { calcBranchPathHashSet } from "@src/background/browser/dom/views";
import {
  type BrowserState,
  BrowserStateHistory,
  URLNotAllowedError
} from "@src/background/browser/views";
import { repairJsonString } from "@src/background/utils";
import { z } from "zod";

import { createLogger } from "@cot/extension-logger";

import type { Action } from "../actions/builder";
import { toolRegistry } from "../actions/tool-registry";
import { Actors, ExecutionState } from "../event/types";
import { AgentStepRecord } from "../history";
import type { OpenAITool, ToolCall } from "../llm/types";
import { createHumanMessage } from "../messages/types";
import {
  ActionResult,
  type AgentOutput,
  agentBrainSchema,
  type WrappedActionResult
} from "../types";
import { expandAgentOutputCalls } from "./agent-output";
import {
  BaseAgent,
  type BaseAgentOptions,
  type ExtraAgentOptions
} from "./base";
import {
  ChatModelAuthError,
  ChatModelBadRequestError,
  ChatModelForbiddenError,
  EXTENSION_CONFLICT_ERROR_MESSAGE,
  ExtensionConflictError,
  isAbortedError,
  isAuthenticationError,
  isBadRequestError,
  isExtensionConflictError,
  isForbiddenError,
  LLM_FORBIDDEN_ERROR_MESSAGE,
  RequestCancelledError
} from "./errors";

const logger = createLogger("NavigatorAgent");

/**
 * Actions that intentionally navigate away from the current page or switch tabs.
 * After one of these executes, the DOM will be completely different — this is expected
 * and should NOT trigger the "Something new appeared" early-exit guard. Instead, the
 * baseline path-hash set is refreshed so subsequent element-index checks are relative
 * to the new page.
 */
const PAGE_CHANGE_ACTIONS = new Set([
  "switch_tab",
  "go_to_url",
  "go_back",
  "go_forward",
  "open_tab",
  "search_google",
  "refresh_page"
]);

/**
 * Action categories for adaptive post-action waiting.
 *
 * Navigation actions may trigger page loads or URL changes → wait for network idle (max 2s).
 * Read-only actions have no side effects on the page → no wait needed.
 * Everything else is a DOM mutation action (scroll, input, etc.) → wait for DOM stability (max 300ms).
 */
const NAVIGATION_ACTIONS = new Set([
  "go_to_url",
  "search_google",
  "go_back",
  "go_forward",
  "open_tab",
  "refresh_page",
  "click_element",
  "switch_tab"
]);

const READ_ONLY_ACTIONS = new Set([
  "done",
  "cache_content",
  "get_dropdown_options",
  "get_tabs",
  "get_url",
  "get_title",
  "screenshot",
  "wait"
]);

/**
 * Schema for the agent's thinking state (used in JSON mode fallback)
 */
const navigatorOutputSchema = z.object({
  current_state: agentBrainSchema,
  action: z.array(z.record(z.unknown()))
});

type NavigatorOutput = z.infer<typeof navigatorOutputSchema>;

/**
 * Result from navigator execution
 */
export interface NavigatorResult {
  done: boolean;
}

/**
 * NavigatorAgent using OpenAI SDK with native tool calling
 */
export class NavigatorAgent extends BaseAgent<
  typeof navigatorOutputSchema,
  NavigatorResult
> {
  constructor(
    actions: Action[],
    options: BaseAgentOptions,
    extraOptions?: Partial<ExtraAgentOptions>
  ) {
    super(navigatorOutputSchema, options, { ...extraOptions, id: "navigator" });
    // Note: Actions are registered in Executor constructor to avoid duplicate registration
  }

  /**
   * Get tools for OpenAI from registered actions
   */
  protected override getToolsForOpenAI(): OpenAITool[] {
    return toolRegistry.getToolsForOpenAI();
  }

  /**
   * Execute the navigator agent
   */
  async execute(): Promise<AgentOutput<NavigatorResult>> {
    const agentOutput: AgentOutput<NavigatorResult> = {
      id: this.id
    };

    let cancelled = false;
    let modelOutputString: string | null = null;
    let browserStateHistory: BrowserStateHistory | null = null;
    let actionResults: ActionResult[] = [];

    try {
      this.context.emitEvent(
        Actors.NAVIGATOR,
        ExecutionState.STEP_START,
        "Navigating..."
      );

      const messageManager = this.context.messageManager;

      // Add the browser state message
      await this.addStateMessageToMemory();
      const currentState = await this.context.browserContext.getCachedState();
      browserStateHistory = new BrowserStateHistory(currentState);

      // Check if the task is paused or stopped
      if (this.context.paused || this.context.stopped) {
        cancelled = true;
        return agentOutput;
      }

      // Get messages and convert to OpenAI format
      const nativeMessages = messageManager.getMessages();
      const messages = this.convertToOpenAIMessages(nativeMessages);

      // Get available tools
      const tools = this.getToolsForOpenAI();

      // Invoke the model with tools
      const raw = await this.invokeWithTools(messages, tools);
      const result = {
        ...raw,
        toolCalls: expandAgentOutputCalls(raw.toolCalls)
      };

      // Check if the task is paused or stopped
      if (this.context.paused || this.context.stopped) {
        cancelled = true;
        return agentOutput;
      }

      // Process tool calls or parsed output
      if (result.toolCalls.length > 0) {
        const planFromTools = {
          evaluation_previous_goal: "Tool call executed",
          memory: result.content ?? "",
          next_goal: "Continue with next action"
        };
        const actionsFromTools = result.toolCalls.map((tc) => ({
          name: tc.function.name,
          args: JSON.parse(tc.function.arguments)
        }));
        logger.info("[Navigator] plan from chat/completions (tool calls)", {
          current_state: planFromTools,
          actions: actionsFromTools
        });

        logger.info(`[TRACE:${this.context.traceId}] NAVIGATOR_ACTIONS`, {
          step: this.context.nSteps,
          mode: "tool_calls",
          actionCount: actionsFromTools.length,
          actions: actionsFromTools.map((a) => ({
            name: a.name,
            args: a.args
          })),
          tokenUsage: result.tokenUsage
        });

        // Execute tool calls
        const toolResults = await this.executeToolCallsWithContext(
          result.toolCalls,
          currentState
        );
        actionResults = toolResults.map(
          (r) =>
            new ActionResult({
              isDone: r.isDone,
              success: r.success,
              extractedContent: r.extractedContent,
              error: r.error,
              includeInMemory: r.includeInMemory,
              interactedElement: r.interactedElement
            })
        );

        // Build a NavigatorOutput from tool-call results so memory is persisted to message history.
        // Without this, the LLM's reasoning about progress is discarded between steps, causing
        // it to repeat actions (e.g. re-opening the same page) because it has no context of prior work.
        const actionSummary = actionsFromTools
          .map((a) => {
            const argsSummary = Object.entries(a.args)
              .filter(([k]) => k !== "intent")
              .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
              .join(", ");
            return argsSummary ? `${a.name}(${argsSummary})` : a.name;
          })
          .join("; ");
        result.output = {
          current_state: {
            evaluation_previous_goal: planFromTools.evaluation_previous_goal,
            memory: planFromTools.memory || `Executed: ${actionSummary}`,
            next_goal: planFromTools.next_goal
          },
          action: result.toolCalls.map((tc) => ({
            [tc.function.name]: JSON.parse(tc.function.arguments)
          }))
        };

        modelOutputString = JSON.stringify(result.output);
      } else if (result.output) {
        // Fallback to JSON mode output
        const actions = this.fixActions(result.output);
        result.output.action = actions;
        modelOutputString = JSON.stringify(result.output);

        logger.info("[Navigator] plan from chat/completions (JSON mode)", {
          current_state: result.output.current_state,
          actions: result.output.action
        });

        logger.info(`[TRACE:${this.context.traceId}] NAVIGATOR_ACTIONS`, {
          step: this.context.nSteps,
          mode: "json_mode",
          actionCount: actions.length,
          actions: actions.map((a) => {
            const entry = Object.entries(a).find(([, v]) => v !== null);
            return entry ? { name: entry[0], args: entry[1] } : a;
          }),
          tokenUsage: result.tokenUsage
        });

        // Execute actions
        actionResults = await this.doMultiAction(actions, currentState);
      } else {
        throw new Error("No tool calls or output from model");
      }

      // Remove the last state message from memory before adding the model output
      this.removeLastStateMessageFromMemory();
      if (result.output) {
        this.addModelOutputToMemory(result.output);
      }

      this.context.actionResults = actionResults;

      // Check if the task is paused or stopped
      if (this.context.paused || this.context.stopped) {
        cancelled = true;
        return agentOutput;
      }

      // Emit event
      this.context.emitEvent(
        Actors.NAVIGATOR,
        ExecutionState.STEP_OK,
        "Navigation done"
      );

      let done = false;
      if (
        actionResults.length > 0 &&
        actionResults[actionResults.length - 1].isDone
      ) {
        done = true;
      }

      agentOutput.result = { done };
      agentOutput.tokenUsage = this.context.lastTokenUsage;
      return agentOutput;
    } catch (error) {
      this.removeLastStateMessageFromMemory();
      const errorMessage =
        error instanceof Error ? error.message : String(error);

      // Check error types
      if (isAuthenticationError(error)) {
        throw new ChatModelAuthError(errorMessage, error);
      } else if (isBadRequestError(error)) {
        throw new ChatModelBadRequestError(errorMessage, error);
      } else if (isAbortedError(error)) {
        throw new RequestCancelledError(errorMessage);
      } else if (isExtensionConflictError(error)) {
        throw new ExtensionConflictError(
          EXTENSION_CONFLICT_ERROR_MESSAGE,
          error
        );
      } else if (isForbiddenError(error)) {
        throw new ChatModelForbiddenError(LLM_FORBIDDEN_ERROR_MESSAGE, error);
      } else if (error instanceof URLNotAllowedError) {
        throw error;
      }

      const errorString = `Navigation failed: ${errorMessage}`;
      logger.error(errorString);
      this.context.emitEvent(
        Actors.NAVIGATOR,
        ExecutionState.STEP_FAIL,
        errorString
      );
      agentOutput.error = errorMessage;
      agentOutput.tokenUsage = this.context.lastTokenUsage;
      return agentOutput;
    } finally {
      if (cancelled) {
        this.removeLastStateMessageFromMemory();
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.STEP_CANCEL,
          "Navigation cancelled"
        );
      }

      if (browserStateHistory) {
        const actionResultsCopy = actionResults.map((result) => {
          return new ActionResult({
            isDone: result.isDone,
            success: result.success,
            extractedContent: result.extractedContent,
            error: result.error,
            includeInMemory: result.includeInMemory,
            interactedElement: result.interactedElement
          });
        });

        const history = new AgentStepRecord(
          modelOutputString,
          actionResultsCopy,
          browserStateHistory
        );
        this.context.history.history.push(history);
      }
    }
  }

  /**
   * Adaptive wait after action execution based on action type.
   *
   * - Navigation actions: wait for network idle, capped at 2s
   * - DOM mutation actions: wait for DOM stability via MutationObserver, capped at 300ms
   * - Read-only actions: no wait
   */
  private async waitAfterAction(actionName: string): Promise<void> {
    if (READ_ONLY_ACTIONS.has(actionName)) {
      return;
    }

    const page = await this.context.browserContext.getCurrentPage();

    if (NAVIGATION_ACTIONS.has(actionName)) {
      // Wait for network idle, capped at 2s to avoid blocking on slow resources
      try {
        await Promise.race([
          page.waitForPageAndFramesLoad(),
          new Promise<void>((resolve) => setTimeout(resolve, 2000))
        ]);
      } catch (error) {
        if (error instanceof URLNotAllowedError) {
          throw error;
        }
        logger.debug("Post-action navigation wait failed:", error);
      }
    } else {
      // DOM mutation action (scroll, input_text, send_keys, etc.)
      // Wait for DOM to stabilize, max 300ms
      await page.waitForDomStable(300);
    }
  }

  /**
   * Execute tool calls with browser context
   */
  private async executeToolCallsWithContext(
    toolCalls: ToolCall[],
    browserState: BrowserState | null
  ): Promise<WrappedActionResult[]> {
    const results: WrappedActionResult[] = [];
    let errCount = 0;

    const browserContext = this.context.browserContext;
    let cachedPathHashes = browserState
      ? await calcBranchPathHashSet(browserState)
      : new Set<string>();

    await browserContext.removeHighlight();

    let prevActionWasNavigation = false;
    for (const [i, toolCall] of toolCalls.entries()) {
      try {
        // Check if the task is paused or stopped
        if (this.context.paused || this.context.stopped) {
          return results;
        }

        const actionName = toolCall.function.name;
        const actionArgs = JSON.parse(toolCall.function.arguments);

        const action = toolRegistry.getAction(actionName);
        if (!action) {
          throw new Error(`Action ${actionName} not found`);
        }

        // Check if new elements appeared on page.
        // Skip the check if the previous action was a navigation action (switch_tab, go_to_url,
        // go_back, open_tab, search_google) because those intentionally change the page/tab, so a
        // different DOM is expected. Instead, refresh the baseline so subsequent actions are
        // compared against the new page.
        const indexArg = action.getIndexArg(actionArgs);
        if (i > 0 && indexArg !== null) {
          // Force vision off at runtime.
          // Previous behavior: browserContext.getState(this.context.options.useVision)
          const newState = await browserContext.getState(false);
          const newPathHashes = await calcBranchPathHashSet(newState);
          if (prevActionWasNavigation) {
            // Intentional page change — reset baseline so the next check is relative to this page
            cachedPathHashes = newPathHashes;
          } else if (!newPathHashes.isSubsetOf(cachedPathHashes)) {
            const msg = `Something new appeared after action ${i} / ${toolCalls.length}`;
            logger.info(msg);
            results.push({
              ...new ActionResult({
                extractedContent: msg,
                includeInMemory: true
              }),
              toolCallId: toolCall.id
            });
            break;
          }
        }

        // Execute the action
        const result = await action.call(actionArgs);
        if (result === undefined) {
          throw new Error(`Action ${actionName} returned undefined`);
        }

        // Record interacted element
        if (indexArg !== null && browserState) {
          const domElement = browserState.selectorMap.get(indexArg);
          if (domElement) {
            const interactedElement =
              HistoryTreeProcessor.convertDomElementToHistoryElement(
                domElement
              );
            result.interactedElement = interactedElement;
          }
        }

        results.push({
          ...result,
          toolCallId: toolCall.id
        });

        // Track whether this action intentionally changes the page context so the
        // next iteration knows to refresh the DOM baseline instead of treating the
        // new page elements as an unexpected change. This covers both explicit
        // navigation actions (switch_tab, go_to_url, …) and click_element when
        // it automatically opened and switched to a new tab.
        prevActionWasNavigation =
          PAGE_CHANGE_ACTIONS.has(actionName) || result.tabChanged;

        // Check if the task is paused or stopped
        if (this.context.paused || this.context.stopped) {
          return results;
        }

        // Adaptive wait based on action type
        await this.waitAfterAction(actionName);
      } catch (error) {
        if (error instanceof URLNotAllowedError) {
          throw error;
        }

        const errorMessage =
          error instanceof Error ? error.message : String(error);
        logger.error("Tool call error", toolCall.function.name, errorMessage);

        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_FAIL,
          errorMessage
        );
        errCount++;

        if (errCount > 3) {
          throw new Error("Too many errors in tool calls", { cause: error });
        }

        results.push({
          ...new ActionResult({
            error: errorMessage,
            isDone: false,
            includeInMemory: true
          }),
          toolCallId: toolCall.id
        });
        prevActionWasNavigation = false;
      }
    }

    return results;
  }

  /**
   * Add the state message to the memory
   */
  public async addStateMessageToMemory() {
    if (this.context.stateMessageAdded) {
      return;
    }

    const messageManager = this.context.messageManager;

    // Handle results that should be included in memory
    if (this.context.actionResults.length > 0) {
      let index = 0;
      for (const r of this.context.actionResults) {
        if (r.includeInMemory) {
          if (r.extractedContent) {
            const msg = createHumanMessage(
              `Action result: ${r.extractedContent}`
            );
            messageManager.addMessageWithTokens(msg);
          }
          if (r.error) {
            const errorText = r.error.toString().trim();
            const lastLine = errorText.split("\n").pop() || "";
            const msg = createHumanMessage(`Action error: ${lastLine}`);
            logger.info("Adding action error to memory", msg.content);
            messageManager.addMessageWithTokens(msg);
          }
          this.context.actionResults[index] = new ActionResult();
        }
        index++;
      }
    }

    const state = await this.prompt.getUserMessage(this.context);
    messageManager.addStateMessage(state);
    this.context.stateMessageAdded = true;
  }

  /**
   * Remove the last state message from the memory
   */
  protected removeLastStateMessageFromMemory() {
    if (!this.context.stateMessageAdded) {
      return;
    }
    const messageManager = this.context.messageManager;
    messageManager.removeLastStateMessage();
    this.context.stateMessageAdded = false;
  }

  /**
   * Add model output to memory
   */
  private addModelOutputToMemory(modelOutput: NavigatorOutput) {
    const messageManager = this.context.messageManager;
    messageManager.addModelOutput(modelOutput);
  }

  /**
   * Fix the actions to be an array of objects
   */
  private fixActions(response: NavigatorOutput): Record<string, unknown>[] {
    let actions: Record<string, unknown>[] = [];
    if (Array.isArray(response.action)) {
      actions = response.action.filter((item: unknown) => item !== null);
      if (actions.length === 0) {
        logger.warning("No valid actions found", response.action);
      }
    } else if (typeof response.action === "string") {
      try {
        logger.warning("Unexpected action format", response.action);
        actions = JSON.parse(response.action);
      } catch {
        try {
          const fixedAction = repairJsonString(response.action);
          logger.info("Fixed action string", fixedAction);
          actions = JSON.parse(fixedAction);
        } catch {
          logger.error(
            "Invalid action format even after repair attempt",
            response.action
          );
          throw new Error("Invalid action output format");
        }
      }
    } else {
      actions = [response.action];
    }
    return actions;
  }

  /**
   * Execute multiple actions
   */
  private async doMultiAction(
    actions: Record<string, unknown>[],
    browserState: BrowserState | null
  ): Promise<ActionResult[]> {
    const results: ActionResult[] = [];
    let errCount = 0;
    logger.info("Actions", actions);

    const browserContext = this.context.browserContext;
    let cachedPathHashes = browserState
      ? await calcBranchPathHashSet(browserState)
      : new Set<string>();

    await browserContext.removeHighlight();

    let prevActionWasNavigation = false;
    for (const [i, action] of actions.entries()) {
      const actionEntry = Object.entries(action).find(
        ([, value]) => value !== null
      );
      if (!actionEntry) {
        logger.warning("No valid action found in action object", action);
        continue;
      }
      const [actionName, actionArgs] = actionEntry;

      try {
        if (this.context.paused || this.context.stopped) {
          return results;
        }

        const actionInstance = toolRegistry.getAction(actionName);
        if (actionInstance === undefined) {
          throw new Error(`Action ${actionName} not exists`);
        }

        // Check if new elements appeared on page.
        // Skip the check if the previous action was a navigation action (switch_tab, go_to_url,
        // go_back, open_tab, search_google) because those intentionally change the page/tab, so a
        // different DOM is expected. Instead, refresh the baseline so subsequent actions are
        // compared against the new page.
        const indexArg = actionInstance.getIndexArg(actionArgs);
        if (i > 0 && indexArg !== null) {
          // Force vision off at runtime.
          // Previous behavior: browserContext.getState(this.context.options.useVision)
          const newState = await browserContext.getState(false);
          const newPathHashes = await calcBranchPathHashSet(newState);
          if (prevActionWasNavigation) {
            // Intentional page change — reset baseline so the next check is relative to this page
            cachedPathHashes = newPathHashes;
          } else if (!newPathHashes.isSubsetOf(cachedPathHashes)) {
            const msg = `Something new appeared after action ${i} / ${actions.length}`;
            logger.info(msg);
            results.push(
              new ActionResult({
                extractedContent: msg,
                includeInMemory: true
              })
            );
            break;
          }
        }

        const result = await actionInstance.call(actionArgs);
        if (result === undefined) {
          throw new Error(`Action ${actionName} returned undefined`);
        }

        if (indexArg !== null && browserState) {
          const domElement = browserState.selectorMap.get(indexArg);
          if (domElement) {
            const interactedElement =
              HistoryTreeProcessor.convertDomElementToHistoryElement(
                domElement
              );
            result.interactedElement = interactedElement;
            logger.info("Interacted element", interactedElement);
          }
        }
        results.push(result);

        // Track whether this action intentionally changes the page context so the
        // next iteration knows to refresh the DOM baseline instead of treating the
        // new page elements as an unexpected change. This covers both explicit
        // navigation actions (switch_tab, go_to_url, …) and click_element when
        // it automatically opened and switched to a new tab.
        prevActionWasNavigation =
          PAGE_CHANGE_ACTIONS.has(actionName) || result.tabChanged;

        if (this.context.paused || this.context.stopped) {
          return results;
        }

        // Adaptive wait based on action type
        await this.waitAfterAction(actionName);
      } catch (error) {
        if (error instanceof URLNotAllowedError) {
          throw error;
        }
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        logger.error(
          "doAction error",
          actionName,
          JSON.stringify(actionArgs, null, 2),
          JSON.stringify(errorMessage, null, 2)
        );
        this.context.emitEvent(
          Actors.NAVIGATOR,
          ExecutionState.ACT_FAIL,
          errorMessage
        );
        errCount++;
        if (errCount > 3) {
          throw new Error("Too many errors in actions", { cause: error });
        }
        results.push(
          new ActionResult({
            error: errorMessage,
            isDone: false,
            includeInMemory: true
          })
        );
        prevActionWasNavigation = false;
      }
    }
    return results;
  }
}
