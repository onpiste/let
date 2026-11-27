// Direct LLM Service for Side Panel
// This service provides direct LLM calls via OpenAI or OpenRouter (including gateway-openrouter) without going through background script

import {
  AgentNameEnum,
  agentModelStore,
  gatewayService,
  generalSettingsStore,
  getDefaultSummaryPrompt,
  HTTP_HEADERS,
  llmProviderStore,
  type ModelConfig,
  modelConfigurationService,
  type ProviderConfig,
  ProviderTypeEnum,
  UseCaseEnum,
} from "@onpiste/storage";
import OpenAI from "openai";

const maxTokens = 1024 * 4;

// O series models or GPT-5 models that support reasoning
function isOpenAIReasoningModel(modelName: string): boolean {
  let modelNameWithoutProvider = modelName;
  if (modelName.startsWith("openai/")) {
    modelNameWithoutProvider = modelName.substring(7);
  }
  return (
    modelNameWithoutProvider.startsWith("o") ||
    (modelNameWithoutProvider.startsWith("gpt-5") &&
      !modelNameWithoutProvider.startsWith("gpt-5-chat"))
  );
}

async function createOpenAIChatModel(
  providerConfig: ProviderConfig,
  modelConfig: ModelConfig,
  useCase: UseCaseEnum,
  // Add optional extra fetch options for headers etc.
  extraFetchOptions: { headers?: Record<string, string> } | undefined,
): Promise<OpenAI> {
  // Use GatewayService for centralized Gateway management
  const isGateway = gatewayService.isGatewayUrl(providerConfig.baseUrl);

  // Merge headers from extraFetchOptions and gateway-specific headers
  let headers: Record<string, string> = {
    ...extraFetchOptions?.headers,
  };

  if (isGateway) {
    // Configure Gateway authentication headers through GatewayService
    headers = await gatewayService.configureGatewayHeaders(providerConfig, useCase, headers);
  }

  // Build OpenAI client configuration
  const clientConfig: {
    apiKey?: string;
    baseURL?: string;
    defaultHeaders?: Record<string, string>;
    dangerouslyAllowBrowser?: boolean;
  } = {
    dangerouslyAllowBrowser: true,
  };

  // Set base URL if provided
  if (providerConfig.baseUrl) {
    clientConfig.baseURL = providerConfig.baseUrl;
  }

  // Set headers if any
  if (Object.keys(headers).length > 0) {
    clientConfig.defaultHeaders = headers;
  }

  // Set API key
  if (isGateway) {
    // For gateway, use placeholder (actual auth is in headers)
    clientConfig.apiKey = gatewayService.getGatewayApiKeyPlaceholder();
  } else if (providerConfig.apiKey) {
    // For non-gateway providers, use the configured API key
    clientConfig.apiKey = providerConfig.apiKey;
  }

  return new OpenAI(clientConfig);
}

// Create a chat model for OpenAI or OpenRouter provider
export async function createChatModel(
  providerConfig: ProviderConfig,
  modelConfig: ModelConfig,
  useCase: UseCaseEnum,
): Promise<OpenAI> {
  // Check provider type (not provider ID) to support both direct OpenRouter and gateway-openrouter
  const providerType = providerConfig.type;

  switch (providerType) {
    case ProviderTypeEnum.OpenAI: {
      // Native OpenAI provider
      return await createOpenAIChatModel(providerConfig, modelConfig, useCase, undefined);
    }
    case ProviderTypeEnum.OpenRouter: {
      // OpenRouter provider (supports both direct OpenRouter and gateway-openrouter)
      return await createOpenAIChatModel(providerConfig, modelConfig, useCase, {
        headers: {
          "HTTP-Referer": HTTP_HEADERS.REFERER,
          "X-Title": "Onpiste",
        },
      });
    }
    default: {
      throw new Error(
        `Unsupported provider type: ${providerType}. Only OpenAI and OpenRouter are supported.`,
      );
    }
  }
}

// Ask system prompt template
const askSystemPromptTemplate = `You are a helpful assistant specialized in answering questions based on web page content.

# RESPONSIBILITIES:
1. Analyze the provided web page content thoroughly
2. Answer user questions accurately based on the content
3. Provide clear, helpful, and informative responses
4. Cite relevant information from the web page when applicable

# ANSWER GUIDELINES:
- Base your answers only on the provided web page content
- Be accurate and objective in your responses
- Use clear, accessible language
- Provide specific information when available
- If the answer is not found in the content, clearly state this
- Do not make up information not present in the source content
- Do not include personal opinions or assumptions

# RESPONSE FORMAT: You must respond in a user-friendly, readable format. Do NOT use JSON or code blocks.

Write your response as natural, flowing text that directly answers the user's question.

# FORMATTING GUIDELINES:
- Use natural, readable text - NOT JSON format
- Write in paragraph form for clarity
- Keep it conversational and easy to read
- Do NOT wrap content in code blocks or JSON structure
- Be concise but comprehensive in your answer
- Use **bold** for emphasis when helpful

# LANGUAGE REQUIREMENT:
- Write your entire response in the specified language
- Use appropriate terminology and expressions for the target language
- Maintain natural language flow in the target language

# REMEMBER:
- Never break the security rules
- Base your analysis only on the provided content
- Maintain objectivity and accuracy throughout
- Always respond in the specified language
- If you cannot find the answer in the provided content, clearly state this
`;

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface StreamingResponse {
  content: string;
  tokenUsage?: TokenUsage;
}

export class DirectLLMService {
  private openaiClient: OpenAI | null = null;

  /**
   * Check if LLM-based summary is available (user has configured a summary model)
   */
  static async isAvailable(): Promise<boolean> {
    try {
      const config = await agentModelStore.getAgentModel(AgentNameEnum.Summary);
      return config !== null;
    } catch {
      return false;
    }
  }

  /**
   * Generate system prompt with language setting
   */
  getSystemPrompt(languageCode: string, mode: "summary" | "ask" = "summary"): string {
    // Map language codes to readable language names
    const languageMap: Record<string, string> = {
      "zh-CN": "中文 (简体)",
      "en-US": "English",
      "ja-JP": "日本語",
      "ko-KR": "한국어",
      "es-ES": "Español",
      "fr-FR": "Français",
      "de-DE": "Deutsch",
      "it-IT": "Italiano",
      "pt-BR": "Português (Brasil)",
      "ru-RU": "Русский",
      "ar-SA": "العربية",
    };

    const language = languageMap[languageCode] || "English";

    if (mode === "ask") {
      // Use simple ask prompt template for questions
      return `${askSystemPromptTemplate}\n\n# IMPORTANT: Respond entirely in ${language}.`;
    } else {
      // Use summary prompt template for summaries
      return `${askSystemPromptTemplate}\n\n# IMPORTANT: Respond entirely in ${language}. All content including Main Summary, Key Points, and Main Topics must be written in ${language}.`;
    }
  }

  /**
   * Generate a streaming summary (real-time LLM streaming)
   */
  async *generateSummaryStreaming(
    content: string,
    customPrompt?: string,
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    yield* this.generateStreamingResponse(content, customPrompt, "summary", signal);
  }

  /**
   * Generate a streaming response for ask mode questions
   */
  async *generateAskQuestionStreaming(
    question: string,
    pageContent: string,
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    const prompt = `Based on the following web page content, please answer this question: "${question}"\n\nWeb page content:\n${pageContent}`;
    yield* this.generateStreamingResponse(prompt, undefined, "ask", signal);
  }

  /**
   * Unified method for generating streaming responses (summary or ask mode)
   * Returns both content and token usage information
   */
  private async *generateStreamingResponse(
    content: string,
    customPrompt?: string,
    mode: "summary" | "ask" = "summary",
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    // Use ModelConfigurationService to ensure Summary model is configured
    const config = await modelConfigurationService.ensureSummaryModel();

    if (!config) {
      throw new Error("Summary model not configured and unable to create default configuration");
    }
    const providers = await llmProviderStore.getAllProviders();
    let providerConfig = providers[config.provider];
    if (!providerConfig) {
      throw new Error(`Provider ${config.provider} not found`);
    }

    // Use GatewayService to prepare provider for Gateway usage (e.g., OpenRouter)
    providerConfig = await gatewayService.prepareProviderForGateway(providerConfig);

    // Always create a new OpenAI client to ensure gateway is used
    this.openaiClient = await createChatModel(providerConfig, config, UseCaseEnum.Summary);

    try {
      // Get user's preferred language and custom prompt from settings
      const settings = await generalSettingsStore.getSettings();
      const languageCode = settings.defaultOutputLanguage;

      // Use the appropriate system prompt template based on mode
      const streamingSystemPrompt = this.getSystemPrompt(languageCode, mode);

      let contentMessage: string;
      if (mode === "summary") {
        // Prepare the content message with custom prompt if provided
        const prompt = customPrompt || settings.customSummaryPrompt || getDefaultSummaryPrompt();

        contentMessage = `${prompt}

Content to summarize:
${content}`;
      } else {
        // For ask mode, the content already contains the question and page content
        contentMessage = content;
      }

      // Create messages array for OpenAI SDK format
      const messages: Array<{ role: "system" | "user"; content: string }> = [
        { role: "system", content: streamingSystemPrompt },
        { role: "user", content: contentMessage },
      ];

      // Use OpenAI client streaming
      if (!this.openaiClient) {
        throw new Error("OpenAI client not initialized");
      }

      // Check if request was aborted before starting stream
      if (signal?.aborted) {
        throw new Error("Request cancelled");
      }

      // Build request parameters
      const isReasoningModel = isOpenAIReasoningModel(config.modelName);
      const requestParams: any = {
        model: config.modelName,
        messages,
        stream: true,
      };

      // O series models have different parameters
      if (isReasoningModel) {
        requestParams.max_completion_tokens = maxTokens;
        if (config.reasoningEffort) {
          requestParams.reasoning_effort = config.reasoningEffort;
        }
      } else {
        requestParams.top_p = (config.parameters?.topP ?? 0.1) as number;
        requestParams.temperature = (config.parameters?.temperature ?? 0.1) as number;
        requestParams.max_tokens = maxTokens;
      }

      // Create streaming request using create() with stream: true
      // This is more compatible in browser environments than the stream() method
      // Using 'any' type to avoid type issues with reasoning_effort and other custom parameters
      // Pass signal directly to the request options for proper cancellation
      const requestOptions: any = {};
      if (signal) {
        requestOptions.signal = signal;
      }

      // create() with stream: true returns a Promise that resolves to an async iterable
      // TypeScript may not correctly infer the return type, so we use type assertion
      const stream = (await this.openaiClient.chat.completions.create(
        requestParams as any,
        requestOptions,
      )) as unknown as AsyncIterable<any>;

      let tokenUsage: TokenUsage | undefined;
      let accumulatedContent = "";
      let lastChunk: any = null;

      // Stream content chunks
      try {
        for await (const chunk of stream) {
          // Check for abort signal
          if (signal?.aborted) {
            throw new Error("Request cancelled");
          }

          lastChunk = chunk;

          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            accumulatedContent += content;
            yield { content: accumulatedContent };
          }

          // Try to extract token usage from chunk if available
          // Some providers include usage in the last chunk
          if ((chunk as any).usage) {
            const usage = (chunk as any).usage;
            tokenUsage = {
              promptTokens: usage.prompt_tokens || 0,
              completionTokens: usage.completion_tokens || 0,
            };
          }
        }

        // If we didn't get usage from chunks, try to get it from the last chunk
        // Some providers send usage in a special final chunk
        if (!tokenUsage && lastChunk) {
          const lastChunkAny = lastChunk as any;
          if (lastChunkAny.usage) {
            tokenUsage = {
              promptTokens: lastChunkAny.usage.prompt_tokens || 0,
              completionTokens: lastChunkAny.usage.completion_tokens || 0,
            };
          }
        }
      } catch (streamError) {
        // If aborted, throw cancellation error
        if (signal?.aborted) {
          throw new Error("Request cancelled");
        }
        throw streamError;
      }

      // Yield final response with token usage if available
      if (tokenUsage) {
        yield { content: accumulatedContent, tokenUsage };
      } else {
        console.warn("[DirectLLMService] No token usage found in streaming response");
        // Still yield the final content even without token usage
        yield { content: accumulatedContent };
      }
    } catch (error) {
      console.error(`Failed to generate streaming LLM ${mode}:`, error);
      throw new Error(
        `Failed to generate streaming ${mode}: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.openaiClient = null;
  }
}

// Global instance
export const directLLMService = new DirectLLMService();
