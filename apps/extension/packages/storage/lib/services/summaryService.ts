/**
 * SummaryService - Provides decision logic for selecting between Nano AI and LLM
 * This service helps determine which AI service to use based on configuration and availability
 */

import { agentModelStore } from "../settings/agentModels";
import { GATEWAY_PROVIDER_ID } from "../settings/llmProviders";
import { AgentNameEnum } from "../settings/types";
import { generalSettingsStore } from "../unified/appSettings";

export class SummaryService {
  private static instance: SummaryService;

  private constructor() {}

  static getInstance(): SummaryService {
    if (!SummaryService.instance) {
      SummaryService.instance = new SummaryService();
    }
    return SummaryService.instance;
  }

  /**
   * Check if summary/ask features are available
   * Returns true if either Nano AI or LLM is available
   */
  async isAvailable(): Promise<boolean> {
    const settings = await generalSettingsStore.getSettings();

    // Check if Nano AI is enabled
    if (settings.enableBuiltInAI) {
      return true;
    }

    // Check if LLM Summary model is configured
    return await this.isLLMAvailable();
  }

  /**
   * Check if LLM is available for summary/ask
   */
  async isLLMAvailable(): Promise<boolean> {
    try {
      const config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);
      return config !== null;
    } catch {
      return false;
    }
  }

  /**
   * Determine whether to use LLM or Nano AI
   * Decision logic:
   * 1. If built-in AI is disabled, must use LLM
   * 2. If built-in AI is enabled:
   *    - If user has explicitly configured LLM Summary model, use LLM
   *    - Otherwise, use Nano AI (don't auto-create Gateway config)
   */
  async shouldUseLLM(): Promise<boolean> {
    const settings = await generalSettingsStore.getSettings();

    // 1. If user disabled built-in AI, must use LLM
    if (!settings.enableBuiltInAI) {
      const hasLLM = await this.isLLMAvailable();
      if (!hasLLM) {
        throw new Error(
          "Built-in AI is disabled but no LLM Summary model is configured. " +
            "Please either enable Built-in AI or configure a Summary model in settings.",
        );
      }
      return true;
    }

    // 2. If built-in AI is enabled, check if user has explicitly configured LLM Summary model
    // Don't auto-create Gateway config when built-in AI is enabled - prioritize Nano AI
    // Also ignore Gateway provider config when built-in AI is enabled (it was auto-created)
    const config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);
    if (config) {
      // If it's Gateway provider, ignore it and use Nano AI instead
      if (config.provider === GATEWAY_PROVIDER_ID) {
        return false;
      }
      // User has explicitly configured a non-Gateway LLM Summary model, use it
      return true;
    }

    // 3. Default to Nano AI (if built-in AI is enabled and no LLM configured)
    return false;
  }

  /**
   * Get a description of which service will be used
   * Useful for UI display
   */
  async getActiveServiceDescription(): Promise<string> {
    try {
      const shouldUseLLM = await this.shouldUseLLM();
      if (shouldUseLLM) {
        const config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);
        return `LLM (${config?.modelName || "default"})`;
      }
      return "Chrome Built-in AI";
    } catch (_error) {
      return "Not configured";
    }
  }
}

// Export singleton instance
export const summaryService = SummaryService.getInstance();
