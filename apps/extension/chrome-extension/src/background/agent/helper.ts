/**
 * The agents' LLM clients. Every call goes to the user's own Cot model
 * (packages/storage/lib/services/cotModel.ts).
 */

import { cotModelConfig, type CotModelRole } from "@cot/extension-storage";

import { createOpenAIClient, type OpenAIClient } from "./llm";

export async function createChatModel(
  role: CotModelRole
): Promise<OpenAIClient> {
  const config = await cotModelConfig(role);
  return createOpenAIClient({
    modelName: config.model,
    apiKey: config.apiKey,
    baseUrl: config.baseURL,
    temperature: config.temperature,
    topP: config.topP
  });
}
