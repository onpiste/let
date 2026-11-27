/**
 * Executor using OpenAI SDK agents
 *
 * This executor uses the new OpenAI SDK-based agents instead of LangChain.
 * It provides the same functionality as the original executor but with:
 * - Native tool calling support
 * - Simplified LLM integration
 * - Better token tracking
 */

import { t } from "@onpiste/i18n";
import { createLogger } from "@onpiste/logger";
import type { GeneralSettingsConfig, TaskMetrics } from "@onpiste/storage";
import { chatHistoryStore, usageLimitsService, usageSyncService } from "@onpiste/storage";
import type BrowserContext from "../browser/context";
import { URLNotAllowedError } from "../browser/views";
import { analytics } from "../services/analytics";
import { ActionBuilder } from "./actions/builder";
import { toolRegistry } from "./actions/tool-registry";
import {
  ChatModelAuthError,
  ChatModelBadRequestError,
  ChatModelForbiddenError,
  ExtensionConflictError,
  MaxFailuresReachedError,
  RequestCancelledError,
} from "./agents/errors";
import { NavigatorAgent } from "./agents/navigator";
import { PlannerAgent, type PlannerOutput } from "./agents/planner";
import { EventManager } from "./event/manager";
import { Actors, type EventCallback, EventType, ExecutionState } from "./event/types";
import { type AgentStepHistory, getStartingUrlFromHistory, summarizeHistory } from "./history";
import type { OpenAIClient } from "./llm";
import MessageManager from "./messages/service";
import { NavigatorPrompt } from "./prompts/navigator";
import { PlannerPrompt } from "./prompts/planner";
import { type ActionResult, AgentContext, type AgentOptions, type AgentOutput } from "./types";

const logger = createLogger("Executor");

/**
 * Extra arguments for executor initialization
 */
export interface ExecutorExtraArgs {
  plannerClient?: OpenAIClient;
  agentOptions?: Partial<AgentOptions>;
  generalSettings?: GeneralSettingsConfig;
}

/**
 * Executor using OpenAI SDK-based agents
 */
export class Executor {
  private readonly navigator: NavigatorAgent;
  private readonly planner: PlannerAgent;
  readonly context: AgentContext;
  private readonly generalSettings: GeneralSettingsConfig | undefined;
  private tasks: string[] = [];
  private taskStartTime: number = 0;
  private totalPromptTokens: number = 0;
  private totalCompletionTokens: number = 0;
  private navigatorPrompt: NavigatorPrompt;
  private plannerPrompt: PlannerPrompt;

  constructor(
    task: string,
    taskId: string,
    browserContext: BrowserContext,
    navigatorClient: OpenAIClient,
    extraArgs?: Partial<ExecutorExtraArgs>,
  ) {
    const messageManager = new MessageManager();
    const plannerClient = extraArgs?.plannerClient ?? navigatorClient;
    const eventManager = new EventManager();

    const context = new AgentContext(
      taskId,
      browserContext,
      messageManager,
      eventManager,
      extraArgs?.agentOptions ?? {},
    );

    this.generalSettings = extraArgs?.generalSettings;
    this.tasks.push(task);
    this.navigatorPrompt = new NavigatorPrompt(context.options.maxActionsPerStep);
    this.plannerPrompt = new PlannerPrompt();

    // Build actions and register with tool registry
    const actionBuilder = new ActionBuilder(context);
    const actions = actionBuilder.buildDefaultActions();

    // Clear and re-register tools to ensure clean state for this executor
    // Note: Only one executor runs at a time (enforced by currentExecutor in background/index.ts)
    // This prevents stale tool registrations from previous executor instances
    toolRegistry.clear();
    toolRegistry.registerActions(actions);

    // Initialize agents with OpenAI clients
    this.navigator = new NavigatorAgent(actions, {
      openaiClient: navigatorClient,
      context: context,
      prompt: this.navigatorPrompt,
    });

    this.planner = new PlannerAgent({
      openaiClient: plannerClient,
      context: context,
      prompt: this.plannerPrompt,
    });

    this.context = context;

    // Initialize message history
    this.context.messageManager.initTaskMessages(this.navigatorPrompt.getSystemMessage(), task);
  }

  /**
   * Subscribe to execution events
   */
  subscribeExecutionEvents(callback: EventCallback): void {
    this.context.eventManager.subscribe(EventType.EXECUTION, callback);
  }

  /**
   * Clear execution event listeners
   */
  clearExecutionEvents(): void {
    this.context.eventManager.clearSubscribers(EventType.EXECUTION);
  }

  /**
   * Add a follow-up task
   */
  addFollowUpTask(task: string): void {
    this.tasks.push(task);
    this.context.messageManager.addNewTask(task);

    // Reset previous action results that are not included in memory
    this.context.actionResults = this.context.actionResults.filter(
      (result) => result.includeInMemory,
    );
  }

  /**
   * Check if task is complete based on planner output
   */
  private checkTaskCompletion(planOutput: AgentOutput<PlannerOutput> | null): boolean {
    if (planOutput?.result?.done) {
      logger.info("✅ Planner confirms task completion");
      if (planOutput.result.final_answer) {
        this.context.finalAnswer = planOutput.result.final_answer;
      }
      return true;
    }
    return false;
  }

  /**
   * Execute the task
   */
  async execute(): Promise<void> {
    const currentTask = this.tasks[this.tasks.length - 1];
    logger.info(`🚀 Executing task: ${currentTask}`);

    // Check usage limits before starting execution
    try {
      const estimatedTokens = usageLimitsService.estimateTokenUsage(
        currentTask,
        undefined,
        "moderate",
      );

      const limitCheck = await usageLimitsService.checkTaskExecutionAllowed({
        estimatedTokens,
        taskTitle: currentTask,
        taskComplexity: "moderate",
      });

      if (!limitCheck.allowed) {
        logger.warning(`Task execution blocked by usage limits: ${limitCheck.message}`);
        this.context.emitEvent(
          Actors.SYSTEM,
          ExecutionState.TASK_FAIL,
          limitCheck.message || "Usage limit exceeded",
        );
        return;
      }

      if (limitCheck.severity === "warning") {
        logger.warning(`Usage limit warning: ${limitCheck.message}`);
      }
    } catch (error) {
      logger.error("Error checking usage limits:", error);
    }

    const context = this.context;
    context.nSteps = 0;
    const allowedMaxSteps = this.context.options.maxSteps;

    // Initialize task metrics tracking
    this.taskStartTime = Date.now();
    this.totalPromptTokens = 0;
    this.totalCompletionTokens = 0;

    let isCompleted = false;
    let capturedCurrentUrl: string | undefined;

    // Track task start in analytics
    await analytics.trackTaskStart(this.context.taskId);

    try {
      this.context.emitEvent(Actors.SYSTEM, ExecutionState.TASK_START, this.context.taskId);
      logger.info(`[TRACE:${this.context.taskId}] TASK_START`, { task: currentTask });

      let step = 0;
      let latestPlanOutput: AgentOutput<PlannerOutput> | null = null;
      let navigatorDone = false;

      for (step = 0; step < allowedMaxSteps; step++) {
        context.stepInfo = {
          stepNumber: context.nSteps,
          maxSteps: context.options.maxSteps,
        };

        logger.info(`🔄 Step ${step + 1} / ${allowedMaxSteps}`);
        logger.info(`[TRACE:${this.context.taskId}] TASK_STEP`, {
          step: step + 1,
          maxSteps: allowedMaxSteps,
          consecutiveFailures: context.consecutiveFailures,
        });
        if (await this.shouldStop()) {
          break;
        }

        // Run planner periodically for guidance
        if (
          this.planner &&
          (context.nSteps % context.options.planningInterval === 0 || navigatorDone)
        ) {
          navigatorDone = false;
          latestPlanOutput = await this.runPlanner();

          if (this.checkTaskCompletion(latestPlanOutput)) {
            break;
          }
        }

        // Execute navigator
        navigatorDone = await this.navigate();

        if (navigatorDone) {
          logger.info("🔄 Navigator indicates completion - will be validated by next planner run");
        }
      }

      isCompleted = latestPlanOutput?.result?.done === true;

      // Capture currentUrl before emitting completion events (which trigger cleanup via TASK_OK/TASK_FAIL/TASK_CANCEL)
      try {
        const page = await this.context.browserContext.getCurrentPage();
        capturedCurrentUrl = page?.url();
      } catch {
        capturedCurrentUrl = undefined;
      }

      if (isCompleted) {
        const finalMessage = this.context.finalAnswer || this.context.taskId;
        this.context.emitEvent(Actors.SYSTEM, ExecutionState.TASK_OK, finalMessage);
        await analytics.trackTaskComplete(this.context.taskId);
      } else if (step >= allowedMaxSteps) {
        logger.error("❌ Task failed: Max steps reached");
        this.context.emitEvent(
          Actors.SYSTEM,
          ExecutionState.TASK_FAIL,
          t("exec_errors_maxStepsReached"),
        );
        await analytics.trackTaskFailed(this.context.taskId, "max_steps_reached");
      } else if (this.context.stopped) {
        this.context.emitEvent(Actors.SYSTEM, ExecutionState.TASK_CANCEL, t("exec_task_cancel"));
        await analytics.trackTaskCancelled(this.context.taskId);
      } else {
        this.context.emitEvent(Actors.SYSTEM, ExecutionState.TASK_PAUSE, t("exec_task_pause"));
      }
    } catch (error) {
      // Capture currentUrl before emit (cleanup runs on TASK_CANCEL/TASK_FAIL)
      try {
        const page = await this.context.browserContext.getCurrentPage();
        capturedCurrentUrl = page?.url();
      } catch {
        capturedCurrentUrl = undefined;
      }

      if (error instanceof RequestCancelledError) {
        this.context.emitEvent(Actors.SYSTEM, ExecutionState.TASK_CANCEL, t("exec_task_cancel"));
        await analytics.trackTaskCancelled(this.context.taskId);
      } else {
        const errorMessage = error instanceof Error ? error.message : String(error);
        this.context.emitEvent(
          Actors.SYSTEM,
          ExecutionState.TASK_FAIL,
          t("exec_task_fail", [errorMessage]),
        );
        const errorCategory = analytics.categorizeError(
          error instanceof Error ? error : errorMessage,
        );
        await analytics.trackTaskFailed(this.context.taskId, errorCategory);
      }
    } finally {
      // Calculate and save task metrics
      const executionTimeMs = Date.now() - this.taskStartTime;
      const taskMetrics: TaskMetrics = {
        executionTimeMs,
        totalTokens: this.totalPromptTokens + this.totalCompletionTokens,
        promptTokens: this.totalPromptTokens,
        completionTokens: this.totalCompletionTokens,
      };

      logger.info(
        `📊 Task metrics - Time: ${executionTimeMs}ms, Total tokens: ${taskMetrics.totalTokens} (Input: ${taskMetrics.promptTokens}, Output: ${taskMetrics.completionTokens})`,
      );

      logger.info(`[TRACE:${this.context.taskId}] TASK_DONE`, {
        completed: isCompleted,
        finalAnswer: this.context.finalAnswer,
        executionTimeMs,
        totalTokens: taskMetrics.totalTokens,
        promptTokens: taskMetrics.promptTokens,
        completionTokens: taskMetrics.completionTokens,
        steps: context.nSteps,
      });

      // Save metrics to chat history
      try {
        await chatHistoryStore.updateSessionMetrics(this.context.taskId, taskMetrics);
      } catch (error) {
        logger.error("Failed to save task metrics:", error);
      }

      // Sync usage data to web backend (use capturedCurrentUrl - getCurrentPage after cleanup would return null)
      try {
        const status = isCompleted ? "success" : "failed";

        await usageSyncService.queueTaskExecution(
          this.context.taskId,
          currentTask,
          status,
          taskMetrics,
          capturedCurrentUrl,
        );

        logger.debug(`Queued task execution for sync: ${currentTask} (${status})`);
      } catch (error) {
        logger.error("Failed to queue task execution for sync:", error);
      }

      // Emit metrics event to UI
      void this.context
        .emitEvent(Actors.SYSTEM, ExecutionState.TASK_METRICS, JSON.stringify(taskMetrics))
        .catch((error) => logger.error("Failed to emit metrics event:", error));

      // Store history if replay is enabled
      if (this.generalSettings?.replayHistoricalTasks) {
        const historyString = JSON.stringify(this.context.history);
        logger.info(`Executor history size: ${historyString.length}`);
        await chatHistoryStore.storeAgentStepHistory(
          this.context.taskId,
          this.tasks[0],
          historyString,
        );
      } else {
        logger.info("Replay historical tasks is disabled, skipping history storage");
      }

      // Clean up structured cache
      if (this.context.structuredCache.size > 0) {
        logger.debug(`Clearing structured cache with ${this.context.structuredCache.size} items`);
        this.context.structuredCache.clear();
      }
    }
  }

  /**
   * Accumulate token usage from agent output
   */
  private accumulateTokenUsage(output: {
    tokenUsage?: { promptTokens: number; completionTokens: number };
  }): void {
    if (output.tokenUsage) {
      this.totalPromptTokens += output.tokenUsage.promptTokens || 0;
      this.totalCompletionTokens += output.tokenUsage.completionTokens || 0;
    }
  }

  /**
   * Run planner and store its output
   */
  private async runPlanner(): Promise<AgentOutput<PlannerOutput> | null> {
    const context = this.context;
    try {
      let positionForPlan = 0;
      if (this.tasks.length > 1 || this.context.nSteps > 0) {
        await this.navigator.addStateMessageToMemory();
        positionForPlan = this.context.messageManager.length() - 1;
      } else {
        positionForPlan = this.context.messageManager.length();
      }

      const planOutput = await this.planner.execute();
      if (planOutput.result) {
        this.context.messageManager.addPlan(JSON.stringify(planOutput.result), positionForPlan);
      }

      this.accumulateTokenUsage(planOutput);

      return planOutput;
    } catch (error) {
      logger.error(`Failed to execute planner: ${error}`);
      if (
        error instanceof ChatModelAuthError ||
        error instanceof ChatModelBadRequestError ||
        error instanceof ChatModelForbiddenError ||
        error instanceof URLNotAllowedError ||
        error instanceof RequestCancelledError ||
        error instanceof ExtensionConflictError
      ) {
        throw error;
      }
      context.consecutiveFailures++;
      logger.error(`Failed to execute planner: ${error}`);
      if (context.consecutiveFailures >= context.options.maxFailures) {
        throw new MaxFailuresReachedError(t("exec_errors_maxFailuresReached"));
      }
      return null;
    }
  }

  /**
   * Execute navigator step
   */
  private async navigate(): Promise<boolean> {
    const context = this.context;
    try {
      if (context.paused || context.stopped) {
        return false;
      }
      const navOutput = await this.navigator.execute();
      if (context.paused || context.stopped) {
        return false;
      }

      this.accumulateTokenUsage(navOutput);

      context.nSteps++;
      if (navOutput.error) {
        throw new Error(navOutput.error);
      }
      context.consecutiveFailures = 0;
      if (navOutput.result?.done) {
        return true;
      }
    } catch (error) {
      logger.error(`Failed to execute step: ${error}`);
      if (
        error instanceof ChatModelAuthError ||
        error instanceof ChatModelBadRequestError ||
        error instanceof ChatModelForbiddenError ||
        error instanceof URLNotAllowedError ||
        error instanceof RequestCancelledError ||
        error instanceof ExtensionConflictError
      ) {
        throw error;
      }
      context.consecutiveFailures++;
      logger.error(`Failed to execute step: ${error}`);
      if (context.consecutiveFailures >= context.options.maxFailures) {
        throw new MaxFailuresReachedError(t("exec_errors_maxFailuresReached"));
      }
    }
    return false;
  }

  /**
   * Check if execution should stop
   */
  private async shouldStop(): Promise<boolean> {
    if (this.context.stopped) {
      logger.info("Agent stopped");
      return true;
    }

    while (this.context.paused) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (this.context.stopped) {
        return true;
      }
    }

    if (this.context.consecutiveFailures >= this.context.options.maxFailures) {
      logger.error(`Stopping due to ${this.context.options.maxFailures} consecutive failures`);
      return true;
    }

    return false;
  }

  /**
   * Cancel execution
   */
  async cancel(): Promise<void> {
    this.context.stop();
  }

  /**
   * Resume execution
   */
  async resume(): Promise<void> {
    this.context.resume();
  }

  /**
   * Pause execution
   */
  async pause(): Promise<void> {
    this.context.pause();
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    try {
      await this.context.browserContext.cleanup();
    } catch (error) {
      logger.error(`Failed to cleanup browser context: ${error}`);
    }
  }

  /**
   * Get current task ID
   */
  async getCurrentTaskId(): Promise<string> {
    return this.context.taskId;
  }

  /**
   * Replay saved history with smart re-execution
   *
   * This method:
   * 1. Loads the saved history to get the original task and starting URL
   * 2. Navigates to the starting URL
   * 3. Provides the historical execution as context to the Navigator/Planner
   * 4. Lets the LLM re-plan and adapt based on current page state
   */
  async replayHistory(sessionId: string): Promise<ActionResult[]> {
    const results: ActionResult[] = [];
    const replayLogger = createLogger("Executor:replayHistory");

    replayLogger.info(`Starting smart replay for session: ${sessionId}`);

    try {
      // 1. Load history from storage
      const historyFromStorage = await chatHistoryStore.loadAgentStepHistory(sessionId);
      if (!historyFromStorage) {
        throw new Error(t("exec_replay_historyNotFound"));
      }

      const history = JSON.parse(historyFromStorage.history) as AgentStepHistory;
      if (history.history.length === 0) {
        throw new Error(t("exec_replay_historyEmpty"));
      }

      replayLogger.info(`Loaded history with ${history.history.length} steps`);

      // 2. Extract starting URL from history
      const startingUrl = getStartingUrlFromHistory(history);
      if (!startingUrl) {
        replayLogger.warning("No starting URL found in history, using current page");
      } else {
        // Navigate to the starting URL
        replayLogger.info(`Navigating to starting URL: ${startingUrl}`);
        this.context.emitEvent(
          Actors.SYSTEM,
          ExecutionState.STEP_START,
          t("exec_replay_navigating", [startingUrl]),
        );

        await this.context.browserContext.navigateTo(startingUrl);

        // Wait for page to load
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // 3. Generate history summary for LLM context
      const historySummary = summarizeHistory(history);
      replayLogger.debug(`Generated history summary:\n${historySummary}`);

      // 4. Set replay context in message manager
      this.context.messageManager.setReplayContext(historySummary);
      this.context.emitEvent(Actors.SYSTEM, ExecutionState.STEP_OK, t("exec_replay_contextLoaded"));

      // 5. Re-initialize task messages with the replay context
      // The original task is stored in historyFromStorage.task
      const originalTask = historyFromStorage.task || this.tasks[0];
      this.tasks = [originalTask];
      logger.info("initTaskMessages", originalTask);
      // Clear existing messages and re-initialize with replay context
      this.context.messageManager.initTaskMessages(
        this.navigatorPrompt.getSystemMessage(),
        originalTask,
      );

      replayLogger.info(`Starting re-execution of task: ${originalTask}`);
      this.context.emitEvent(Actors.SYSTEM, ExecutionState.STEP_START, t("exec_replay_starting"));

      // 6. Run normal execution (Navigator will see the replay context)
      await this.execute();

      // Collect results from context
      for (const result of this.context.actionResults) {
        results.push(result);
      }

      return results;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      replayLogger.error(`Replay failed: ${errorMessage}`);
      this.context.emitEvent(
        Actors.SYSTEM,
        ExecutionState.TASK_FAIL,
        t("exec_replay_fail", [errorMessage]),
      );
      const errorCategory = analytics.categorizeError(
        error instanceof Error ? error : errorMessage,
      );
      await analytics.trackTaskFailed(this.context.taskId, errorCategory);
      throw error;
    } finally {
      // Clear replay context after execution
      this.context.messageManager.clearReplayContext();
    }
  }
}
