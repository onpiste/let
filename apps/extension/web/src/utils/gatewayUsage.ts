/**
 * Gateway Token Usage Extraction Utilities
 *
 * Supports multiple LLM provider response formats:
 * - OpenAI/Azure OpenAI: response.usage (prompt_tokens, completion_tokens)
 * - Anthropic Claude: response.usage (input_tokens, output_tokens)
 * - Google Gemini: response.usage_metadata (promptTokenCount, candidatesTokenCount)
 * - OpenRouter: response.usage (prompt_tokens, completion_tokens)
 * - Cloudflare Gateway: response.usage (prompt_tokens, completion_tokens)
 */

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

/**
 * Extract token usage from LLM response
 * Handles multiple provider formats
 */
export function extractTokenUsage(responseData: any): TokenUsage | null {
  if (!responseData) {
    return null;
  }

  // Try to extract from different possible locations based on LLM provider
  const usage =
    responseData?.usage || // OpenAI/OpenRouter/Cloudflare Gateway standard format
    responseData?.usage_metadata || // Google Gemini format
    responseData?.response_metadata?.usage; // Nested format

  if (!usage) {
    return null;
  }

  // Extract tokens with support for different field names
  const promptTokens =
    usage.prompt_tokens ?? // OpenAI, OpenRouter, Cloudflare
    usage.input_tokens ?? // Anthropic
    usage.promptTokenCount ?? // Gemini
    0;

  const completionTokens =
    usage.completion_tokens ?? // OpenAI, OpenRouter, Cloudflare
    usage.output_tokens ?? // Anthropic
    usage.candidatesTokenCount ?? // Gemini
    0;

  const totalTokens =
    usage.total_tokens ?? // Most providers
    promptTokens + completionTokens;

  // Only return if we have valid token counts
  if (promptTokens > 0 || completionTokens > 0) {
    return {
      promptTokens,
      completionTokens,
      totalTokens,
    };
  }

  return null;
}
