import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { createWorkersAI } from "workers-ai-provider";

import type { Settings } from "@runlet/shared";

import { log } from "../../log/logger";
import {
  fallbackChain,
  withCapacityFallback,
  WORKERS_AI_FALLBACKS
} from "./model-fallback";

/**
 * The model for the user's chosen provider. A plain string is a Workers AI
 * model id, which Think runs through the AI binding.
 */
export function modelFor({
  provider,
  model,
  apiKeys
}: Settings): string | LanguageModel {
  switch (provider) {
    case "workers-ai":
      return model;
    case "openai":
      return createOpenAI({ apiKey: apiKeys.openai })(model);
    case "anthropic":
      return createAnthropic({ apiKey: apiKeys.anthropic })(model);
    case "google":
      return createGoogleGenerativeAI({ apiKey: apiKeys.google })(model);
    case "deepseek":
      return createDeepSeek({ apiKey: apiKeys.deepseek })(model);
  }
}

/** Whether turns run on the user's own API key rather than the deployment's. */
export function paidByUser({ provider, apiKeys }: Settings) {
  return provider !== "workers-ai" && Boolean(apiKeys[provider]);
}

/** Like modelFor, but a model object even for Workers AI, for direct calls. */
export function languageModelFor(settings: Settings, env: Env): LanguageModel {
  const model = modelFor(settings);
  if (typeof model !== "string") return model;
  const workersAI = createWorkersAI({ binding: env.AI });
  return withWorkersAIFallback(model, (id) => workersAI(id));
}

/**
 * A Workers AI model that moves on to the next fallback when its GPU pool is
 * out of capacity, rather than failing the turn. `build` makes one model.
 */
export function withWorkersAIFallback(
  model: string,
  build: (model: string) => LanguageModel
) {
  return withCapacityFallback(
    fallbackChain(model, WORKERS_AI_FALLBACKS),
    (id) => {
      const leg = build(id);
      if (typeof leg === "string" || leg.specificationVersion !== "v4") {
        throw new Error(`Unexpected model for ${id}`);
      }
      return leg;
    },
    (from, to) => {
      log.warn("model", "Model out of capacity, falling back", {
        model: from,
        fallback: to
      });
    }
  );
}
