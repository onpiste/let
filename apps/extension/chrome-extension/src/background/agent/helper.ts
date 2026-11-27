/**
 * Helper functions for creating OpenAI clients
 *
 * This file provides factory functions for creating OpenAI SDK clients
 * with proper configuration for different providers (OpenAI, OpenRouter, Gemini).
 */

import {
  gatewayService,
  HTTP_HEADERS,
  type ModelConfig,
  type ProviderConfig,
  ProviderTypeEnum,
  type UseCaseEnum,
} from "@onpiste/storage";
import { createOpenAIClient, type OpenAIClient, type OpenAIClientConfig } from "./llm";

/**
 * Create an OpenAI client for the given provider and model configuration
 */
export async function createChatModel(
  providerConfig: ProviderConfig,
  modelConfig: ModelConfig,
  useCase: UseCaseEnum,
): Promise<OpenAIClient> {
  const providerType = providerConfig.type;

  switch (providerType) {
    case ProviderTypeEnum.OpenAI: {
      // Native OpenAI provider
      return await createOpenAIClientFromConfig(providerConfig, modelConfig, useCase, undefined);
    }
    case ProviderTypeEnum.OpenRouter: {
      // OpenRouter provider (supports both direct OpenRouter and gateway-openrouter)
      return await createOpenAIClientFromConfig(providerConfig, modelConfig, useCase, {
        "HTTP-Referer": HTTP_HEADERS.REFERER,
        "X-Title": "Onpiste",
      });
    }
    case ProviderTypeEnum.Gemini: {
      // For Gemini, we route through OpenRouter via the gateway
      // This allows us to use the same OpenAI SDK interface
      const geminiProviderConfig = {
        ...providerConfig,
        type: ProviderTypeEnum.OpenRouter,
      };
      return await createOpenAIClientFromConfig(geminiProviderConfig, modelConfig, useCase, {
        "HTTP-Referer": HTTP_HEADERS.REFERER,
        "X-Title": "Onpiste",
      });
    }
    default: {
      throw new Error(
        `Unsupported provider type: ${providerType}. Only OpenAI, OpenRouter, and Gemini are supported.`,
      );
    }
  }
}

/**
 * Create an OpenAI client from provider and model configuration
 */
async function createOpenAIClientFromConfig(
  providerConfig: ProviderConfig,
  modelConfig: ModelConfig,
  useCase: UseCaseEnum,
  extraHeaders?: Record<string, string>,
): Promise<OpenAIClient> {
  // Use GatewayService to prepare provider for Gateway usage (e.g., OpenRouter)
  // This ensures the baseUrl is updated to use the current API_URL from constants
  const preparedProviderConfig = await gatewayService.prepareProviderForGateway(providerConfig);

  // Use GatewayService for centralized Gateway management
  const isGateway = gatewayService.isGatewayUrl(preparedProviderConfig.baseUrl);

  // Merge headers from extraHeaders and gateway-specific headers
  let headers: Record<string, string> = {
    ...extraHeaders,
  };

  if (isGateway) {
    // Configure Gateway authentication headers through GatewayService
    headers = await gatewayService.configureGatewayHeaders(
      preparedProviderConfig,
      useCase,
      headers,
    );
  }

  // Determine API key
  let apiKey: string;
  if (isGateway) {
    // Use Gateway's API key placeholder
    apiKey = gatewayService.getGatewayApiKeyPlaceholder();
  } else if (preparedProviderConfig.apiKey) {
    // For non-gateway providers, use the configured API key
    apiKey = preparedProviderConfig.apiKey;
  } else {
    throw new Error("No API key configured for provider");
  }

  // Get temperature and topP from model config
  const temperature = (modelConfig.parameters?.temperature ?? 0.1) as number;
  const topP = (modelConfig.parameters?.topP ?? 0.1) as number;

  // Build client config
  const clientConfig: OpenAIClientConfig = {
    modelName: modelConfig.modelName,
    apiKey: apiKey,
    baseUrl: preparedProviderConfig.baseUrl,
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    temperature,
    topP,
  };

  return createOpenAIClient(clientConfig);
}
