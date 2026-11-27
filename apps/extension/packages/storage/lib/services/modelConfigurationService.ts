/**
 * ModelConfigurationService - Centralized model configuration management
 * Ensures all required models are configured and provides default Gateway configurations
 */

import { AuthGuard } from "../auth/authGuard";
import { agentModelStore, type ModelConfig } from "../settings/agentModels";
import {
  GATEWAY_PROVIDER_ID,
  llmProviderStore,
  type ProviderConfig,
  ProviderTypeEnum,
} from "../settings/llmProviders";
import { AgentNameEnum } from "../settings/types";
import { gatewayService } from "./gatewayService";

export class ModelConfigurationService {
  private static instance: ModelConfigurationService;

  private constructor() {}

  static getInstance(): ModelConfigurationService {
    if (!ModelConfigurationService.instance) {
      ModelConfigurationService.instance = new ModelConfigurationService();
    }
    return ModelConfigurationService.instance;
  }

  /**
   * Ensure all required models for agent execution are configured
   */
  async ensureRequiredModels(): Promise<void> {
    await Promise.all([this.ensureNavigatorModel(), this.ensurePlannerModel()]);
  }

  /**
   * Ensure Navigator model is configured
   * Creates default Gateway configuration if not configured and user is authenticated
   * Prioritizes user-configured OpenRouter provider if available
   */
  async ensureNavigatorModel(): Promise<ModelConfig | null> {
    let config = await agentModelStore.getAgentModel(AgentNameEnum.Navigator);

    if (!config) {
      const isAuthenticated = await AuthGuard.isAuthenticated();
      if (isAuthenticated) {
        // Check if user has configured OpenRouter provider with API key
        const userOpenRouterProvider = await this.findUserConfiguredOpenRouter();
        if (userOpenRouterProvider) {
          // Use user's OpenRouter provider
          await agentModelStore.setAgentModel(AgentNameEnum.Navigator, {
            provider: userOpenRouterProvider.id,
            modelName: userOpenRouterProvider.config.modelNames?.[0] || "default",
          });
          config = await agentModelStore.getAgentModel(AgentNameEnum.Navigator);
        } else {
          // No user configuration, use Gateway as default
          config = await this.createDefaultGatewayModel(AgentNameEnum.Navigator);
        }
      }
    }

    return config || null;
  }

  /**
   * Ensure Planner model is configured
   * Creates default Gateway configuration if not configured and user is authenticated
   * Prioritizes user-configured OpenRouter provider if available
   */
  async ensurePlannerModel(): Promise<ModelConfig | null> {
    let config = await agentModelStore.getAgentModel(AgentNameEnum.Planner);

    if (!config) {
      const isAuthenticated = await AuthGuard.isAuthenticated();
      if (isAuthenticated) {
        // Check if user has configured OpenRouter provider with API key
        const userOpenRouterProvider = await this.findUserConfiguredOpenRouter();
        if (userOpenRouterProvider) {
          // Use user's OpenRouter provider
          await agentModelStore.setAgentModel(AgentNameEnum.Planner, {
            provider: userOpenRouterProvider.id,
            modelName: userOpenRouterProvider.config.modelNames?.[0] || "default",
          });
          config = await agentModelStore.getAgentModel(AgentNameEnum.Planner);
        } else {
          // No user configuration, use Gateway as default
          config = await this.createDefaultGatewayModel(AgentNameEnum.Planner);
        }
      }
    }

    return config || null;
  }

  /**
   * Ensure Summary model is configured (used for Ask mode and summaries)
   * Creates default Gateway configuration if not configured and user is authenticated
   * Prioritizes user-configured OpenRouter provider if available
   */
  async ensureSummaryModel(): Promise<ModelConfig | null> {
    let config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);

    if (!config) {
      const isAuthenticated = await AuthGuard.isAuthenticated();
      if (isAuthenticated) {
        // Check if user has configured OpenRouter provider with API key
        const userOpenRouterProvider = await this.findUserConfiguredOpenRouter();
        if (userOpenRouterProvider) {
          // Use user's OpenRouter provider
          await agentModelStore.setAgentModel(AgentNameEnum.Summary, {
            provider: userOpenRouterProvider.id,
            modelName: userOpenRouterProvider.config.modelNames?.[0] || "default",
          });
          config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);
        } else {
          // No user configuration, use Gateway as default
          config = await this.createDefaultGatewayModel(AgentNameEnum.Summary);
        }
      }
    }

    return config || null;
  }

  /**
   * Find user-configured OpenRouter provider with API key
   * @returns Provider ID and config if found, null otherwise
   * @private
   */
  private async findUserConfiguredOpenRouter(): Promise<{
    id: string;
    config: ProviderConfig;
  } | null> {
    const providers = await llmProviderStore.getAllProviders();

    // Find OpenRouter provider that is not the Gateway provider and has API key
    for (const [providerId, providerConfig] of Object.entries(providers)) {
      // Skip Gateway provider
      if (providerId === GATEWAY_PROVIDER_ID) {
        continue;
      }

      // Check if it's OpenRouter type and has API key
      if (providerConfig.type === ProviderTypeEnum.OpenRouter && providerConfig.apiKey?.trim()) {
        return { id: providerId, config: providerConfig };
      }
    }

    return null;
  }

  /**
   * Create default Gateway model configuration for an agent
   * @private
   */
  private async createDefaultGatewayModel(agent: AgentNameEnum): Promise<ModelConfig> {
    // Ensure user is authenticated
    await AuthGuard.requireAuth();

    // Ensure Gateway provider is initialized
    await gatewayService.ensureGatewayProvider();

    // Create default configuration
    const config: ModelConfig = {
      provider: GATEWAY_PROVIDER_ID,
      modelName: "default", // Gateway API will map this to appropriate model
    };

    await agentModelStore.setAgentModel(agent, config);
    return config;
  }

  /**
   * Check if all required models are configured
   */
  async hasRequiredModels(): Promise<boolean> {
    const [navigator, planner] = await Promise.all([
      agentModelStore.getAgentModel(AgentNameEnum.Navigator),
      agentModelStore.getAgentModel(AgentNameEnum.Planner),
    ]);

    return navigator !== null && planner !== null;
  }

  /**
   * Check if Summary model is configured
   */
  async hasSummaryModel(): Promise<boolean> {
    const config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);
    return config !== null;
  }

  /**
   * Check if any models are configured (for determining if user has set up the app)
   */
  async hasAnyConfiguredModels(): Promise<boolean> {
    const isAuthenticated = await AuthGuard.isAuthenticated();

    // If authenticated, Gateway provides defaults
    if (isAuthenticated) {
      return true;
    }

    // Otherwise, check if user has manually configured any models
    const configuredAgents = await agentModelStore.getConfiguredAgents();
    return configuredAgents.length > 0;
  }
}

// Export singleton instance
export const modelConfigurationService = ModelConfigurationService.getInstance();
