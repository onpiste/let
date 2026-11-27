import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import type { BaseStorage } from "../base/types";
import { API_URL } from "../constants";
import {
  type AgentNameEnum,
  llmProviderModelNames,
  llmProviderParameters,
  ProviderTypeEnum,
} from "./types";

// Re-export types for external use
export { ProviderTypeEnum };

// Interface for a single provider configuration
export interface ProviderConfig {
  name?: string; // Display name in the options
  type?: ProviderTypeEnum; // Help to decide which LangChain ChatModel package to use
  apiKey: string; // Must be provided, but may be empty for local models
  baseUrl?: string; // Optional base URL if provided // For Azure: Endpoint
  modelNames?: string[]; // Chosen model names (NOT used for Azure OpenAI)
  createdAt?: number; // Timestamp in milliseconds when the provider was created
  // Azure Specific Fields:
  azureDeploymentNames?: string[]; // Azure deployment names array
  azureApiVersion?: string;
}

// Interface for storing multiple LLM provider configurations
// The key is the provider id, which is the same as the provider type for built-in providers, but is custom for custom providers
export interface LLMKeyRecord {
  providers: Record<string, ProviderConfig>;
}

export type LLMProviderStorage = BaseStorage<LLMKeyRecord> & {
  setProvider: (providerId: string, config: ProviderConfig) => Promise<void>;
  getProvider: (providerId: string) => Promise<ProviderConfig | undefined>;
  removeProvider: (providerId: string) => Promise<void>;
  hasProvider: (providerId: string) => Promise<boolean>;
  getAllProviders: () => Promise<Record<string, ProviderConfig>>;
};

// Storage for LLM provider configurations
// use "llm-api-keys" as the key for the storage, for backward compatibility
const storage = createStorage<LLMKeyRecord>(
  "llm-api-keys",
  { providers: {} },
  {
    storageEnum: StorageEnum.Local,
    liveUpdate: true,
  },
);

// Helper function to determine provider type from provider name
// Make sure to update this function if you add a new provider type
export function getProviderTypeByProviderId(providerId: string): ProviderTypeEnum {
  // Check if this is an Azure provider (either the main one or one with a custom ID)
  if (providerId === ProviderTypeEnum.AzureOpenAI) {
    return ProviderTypeEnum.AzureOpenAI;
  }

  // Handle custom Azure providers with IDs like azure_openai_2
  if (typeof providerId === "string" && providerId.startsWith(`${ProviderTypeEnum.AzureOpenAI}_`)) {
    return ProviderTypeEnum.AzureOpenAI;
  }

  // Handle standard provider types
  switch (providerId) {
    case ProviderTypeEnum.OpenAI:
    case ProviderTypeEnum.Anthropic:
    case ProviderTypeEnum.DeepSeek:
    case ProviderTypeEnum.Gemini:
    case ProviderTypeEnum.Grok:
    case ProviderTypeEnum.Ollama:
    case ProviderTypeEnum.OpenRouter:
    case ProviderTypeEnum.Groq:
    case ProviderTypeEnum.Cerebras:
      return providerId;
    default:
      return ProviderTypeEnum.CustomOpenAI;
  }
}

// Helper function to get display name from provider id
// Make sure to update this function if you add a new provider type
export function getDefaultDisplayNameFromProviderId(providerId: string): string {
  switch (providerId) {
    case ProviderTypeEnum.OpenAI:
      return "OpenAI";
    case ProviderTypeEnum.Anthropic:
      return "Anthropic";
    case ProviderTypeEnum.DeepSeek:
      return "DeepSeek";
    case ProviderTypeEnum.Gemini:
      return "Gemini";
    case ProviderTypeEnum.Grok:
      return "Grok";
    case ProviderTypeEnum.Ollama:
      return "Ollama";
    case ProviderTypeEnum.AzureOpenAI:
      return "Azure OpenAI";
    case ProviderTypeEnum.OpenRouter:
      return "OpenRouter";
    case ProviderTypeEnum.Groq:
      return "Groq";
    case ProviderTypeEnum.Cerebras:
      return "Cerebras";
    case ProviderTypeEnum.Llama:
      return "Llama";
    default:
      return providerId; // Use the provider id as display name for custom providers by default
  }
}

// Get default configuration for built-in providers
export function getDefaultProviderConfig(providerId: string): ProviderConfig {
  switch (providerId) {
    case ProviderTypeEnum.OpenAI:
    case ProviderTypeEnum.Anthropic:
    case ProviderTypeEnum.DeepSeek:
    case ProviderTypeEnum.Gemini:
    case ProviderTypeEnum.Grok:
    case ProviderTypeEnum.OpenRouter: // OpenRouter uses modelNames
    case ProviderTypeEnum.Groq: // Groq uses modelNames
    case ProviderTypeEnum.Cerebras: // Cerebras uses modelNames
    case ProviderTypeEnum.Llama: // Llama uses modelNames
      return {
        apiKey: "",
        name: getDefaultDisplayNameFromProviderId(providerId),
        type: providerId,
        baseUrl:
          providerId === ProviderTypeEnum.OpenRouter
            ? "https://openrouter.ai/api/v1"
            : providerId === ProviderTypeEnum.Llama
              ? "https://api.llama.com/v1"
              : undefined,
        modelNames: [...(llmProviderModelNames[providerId] || [])],
        createdAt: Date.now(),
      };

    case ProviderTypeEnum.Ollama:
      return {
        apiKey: "ollama", // Set default API key for Ollama
        name: getDefaultDisplayNameFromProviderId(ProviderTypeEnum.Ollama),
        type: ProviderTypeEnum.Ollama,
        modelNames: llmProviderModelNames[providerId],
        baseUrl: "http://localhost:11434",
        createdAt: Date.now(),
      };
    case ProviderTypeEnum.AzureOpenAI:
      return {
        apiKey: "", // User needs to provide API Key
        name: getDefaultDisplayNameFromProviderId(ProviderTypeEnum.AzureOpenAI),
        type: ProviderTypeEnum.AzureOpenAI,
        baseUrl: "", // User needs to provide Azure endpoint
        // modelNames: [], // Not used for Azure configuration
        azureDeploymentNames: [], // Azure deployment names
        azureApiVersion: "2024-02-15-preview", // Provide a common default API version
        createdAt: Date.now(),
      };
    default: // Handles CustomOpenAI
      return {
        apiKey: "",
        name: getDefaultDisplayNameFromProviderId(providerId),
        type: ProviderTypeEnum.CustomOpenAI,
        baseUrl: "",
        modelNames: [], // Custom providers use modelNames
        createdAt: Date.now(),
      };
  }
}

export function getDefaultAgentModelParams(
  providerId: string,
  agentName: AgentNameEnum,
): Record<string, number> {
  const newParameters = llmProviderParameters[providerId as keyof typeof llmProviderParameters]?.[
    agentName
  ] || {
    temperature: 0.1,
    topP: 0.1,
  };
  return newParameters;
}

// System provider ID constant
export const GATEWAY_PROVIDER_ID = "gateway-openrouter";

// Helper function to check if a provider is a system provider
// System providers are identified by the "gateway-" prefix
export function isSystemProvider(providerId: string): boolean {
  return providerId.startsWith("gateway-");
}

// Helper function to ensure gateway provider exists in storage
// This creates the gateway provider if it doesn't exist
async function ensureGatewayProvider(): Promise<void> {
  const data = await storage.get();
  const providers = data?.providers || {};

  // If gateway provider doesn't exist, create it
  if (!providers[GATEWAY_PROVIDER_ID]) {
    const gatewayProvider: ProviderConfig = {
      apiKey: "", // Not needed, gateway handles it via user auth token
      name: "OpenRouter (Gateway)",
      type: ProviderTypeEnum.OpenRouter,
      baseUrl: `${API_URL}/api/gateway`,
      modelNames: [...(llmProviderModelNames[ProviderTypeEnum.OpenRouter] || [])],
      createdAt: Date.now(),
    };

    await storage.set({
      providers: {
        ...providers,
        [GATEWAY_PROVIDER_ID]: gatewayProvider,
      },
    });
  }
}

// Helper function to ensure backward compatibility for provider configs
function ensureBackwardCompatibility(providerId: string, config: ProviderConfig): ProviderConfig {
  // Log input config

  const updatedConfig = { ...config };

  // Ensure name exists
  if (!updatedConfig.name) {
    updatedConfig.name = getDefaultDisplayNameFromProviderId(providerId);
  }
  // Ensure type exists
  if (!updatedConfig.type) {
    updatedConfig.type = getProviderTypeByProviderId(providerId);
  }

  // Handle Azure specifics
  if (updatedConfig.type === ProviderTypeEnum.AzureOpenAI) {
    // Ensure Azure fields exist, provide defaults if missing
    if (updatedConfig.azureApiVersion === undefined) {
      updatedConfig.azureApiVersion = "2024-02-15-preview";
    }

    // Initialize azureDeploymentNames array if it doesn't exist yet
    if (!updatedConfig.azureDeploymentNames) {
      updatedConfig.azureDeploymentNames = [];
    }

    // CRITICAL: Delete modelNames if it exists for Azure type to clean up old configs
    if (Object.hasOwn(updatedConfig, "modelNames")) {
      delete updatedConfig.modelNames;
    }
  } else {
    // Ensure modelNames exists ONLY for non-Azure types
    if (!updatedConfig.modelNames) {
      updatedConfig.modelNames =
        llmProviderModelNames[providerId as keyof typeof llmProviderModelNames] || [];
    }
  }

  // Ensure createdAt exists
  if (!updatedConfig.createdAt) {
    updatedConfig.createdAt = new Date("03/04/2025").getTime();
  }

  // Log output config
  return updatedConfig;
}

export const llmProviderStore: LLMProviderStorage = {
  ...storage,
  async setProvider(providerId: string, config: ProviderConfig) {
    if (!providerId) {
      throw new Error("Provider id cannot be empty");
    }

    // Prevent modification of system providers (but allow creation if it doesn't exist)
    if (isSystemProvider(providerId)) {
      const current = (await storage.get()) || { providers: {} };
      if (current.providers[providerId]) {
        throw new Error("System providers cannot be modified");
      }
      // If it doesn't exist, allow creation (this handles the initial setup)
    }

    if (config.apiKey === undefined) {
      throw new Error("API key must be provided (can be empty for local models)");
    }

    const providerType = config.type || getProviderTypeByProviderId(providerId);

    if (providerType === ProviderTypeEnum.AzureOpenAI) {
      if (!config.baseUrl?.trim()) {
        throw new Error("Azure Endpoint (baseUrl) is required");
      }
      if (!config.azureDeploymentNames || config.azureDeploymentNames.length === 0) {
        throw new Error("At least one Azure Deployment Name is required");
      }
      if (!config.azureApiVersion?.trim()) {
        throw new Error("Azure API Version is required");
      }
      if (!config.apiKey?.trim()) {
        throw new Error("API Key is required for Azure OpenAI");
      }
    } else if (
      providerType !== ProviderTypeEnum.CustomOpenAI &&
      providerType !== ProviderTypeEnum.Ollama
    ) {
      // Allow empty API key for gateway providers (they use user auth token instead)
      const isGatewayProvider = providerId.startsWith("gateway-");
      if (!isGatewayProvider && !config.apiKey?.trim()) {
        throw new Error(
          `API Key is required for ${getDefaultDisplayNameFromProviderId(providerId)}`,
        );
      }
    }

    if (providerType !== ProviderTypeEnum.AzureOpenAI) {
      if (!config.modelNames || config.modelNames.length === 0) {
        console.warn(
          `Provider ${providerId} of type ${providerType} is being saved without model names.`,
        );
      }
    }

    const completeConfig: ProviderConfig = {
      apiKey: config.apiKey || "",
      baseUrl: config.baseUrl,
      name: config.name || getDefaultDisplayNameFromProviderId(providerId),
      type: providerType,
      createdAt: config.createdAt || Date.now(),
      ...(providerType === ProviderTypeEnum.AzureOpenAI
        ? {
            azureDeploymentNames: config.azureDeploymentNames || [],
            azureApiVersion: config.azureApiVersion,
          }
        : {
            modelNames: config.modelNames || [],
          }),
    };

    const current = (await storage.get()) || { providers: {} };
    await storage.set({
      providers: {
        ...current.providers,
        [providerId]: completeConfig,
      },
    });
  },
  async getProvider(providerId: string) {
    const data = (await storage.get()) || { providers: {} };
    const config = data.providers[providerId];
    return config ? ensureBackwardCompatibility(providerId, config) : undefined;
  },
  async removeProvider(providerId: string) {
    // Prevent deletion of system providers
    if (isSystemProvider(providerId)) {
      throw new Error("System providers cannot be deleted");
    }

    const current = (await storage.get()) || { providers: {} };
    const newProviders = { ...current.providers };
    delete newProviders[providerId];
    await storage.set({ providers: newProviders });
  },
  async hasProvider(providerId: string) {
    const data = (await storage.get()) || { providers: {} };
    return providerId in data.providers;
  },

  async getAllProviders() {
    // Ensure gateway provider exists before returning providers
    await ensureGatewayProvider();

    const data = await storage.get();
    const providers = { ...data.providers };

    // Add backward compatibility for all providers
    for (const [providerId, config] of Object.entries(providers)) {
      providers[providerId] = ensureBackwardCompatibility(providerId, config);
    }

    return providers;
  },
};
