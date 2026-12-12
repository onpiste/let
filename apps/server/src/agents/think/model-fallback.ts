import { APICallError, RetryError, type LanguageModel } from "ai";

/**
 * Workers AI models tried, in order, when the chosen one is out of capacity.
 * They are different families from the default so one busy GPU pool doesn't
 * take them all down, and they handle tool calls. A fork can change them.
 */
export const WORKERS_AI_FALLBACKS = [
  "@cf/openai/gpt-oss-120b",
  "@cf/zai-org/glm-4.7-flash"
];

/** Workers AI's "Capacity temporarily exceeded" error code. */
const CAPACITY_EXCEEDED = 3040;

/**
 * Whether another model could answer where this one failed: Workers AI was
 * out of capacity for it, or the upstream failed. A daily limit (3036), a bad
 * request or an aborted turn would fail on every model, so they don't count.
 */
export function isCapacityError(error: unknown) {
  if (!APICallError.isInstance(error)) return false;
  const data: unknown = error.data;
  if (
    typeof data === "object" &&
    data !== null &&
    "workersAIErrorCode" in data &&
    data.workersAIErrorCode === CAPACITY_EXCEEDED
  ) {
    return true;
  }
  return (error.statusCode ?? 0) >= 500;
}

/**
 * A turn's error when every model in the chain was out of capacity, which
 * the AI SDK reports as a RetryError after its own retries.
 */
export function outOfCapacity(error: unknown) {
  return isCapacityError(
    RetryError.isInstance(error) ? error.lastError : error
  );
}

/** What the user reads instead of the raw provider error. */
export const OUT_OF_CAPACITY_MESSAGE =
  "The AI models are busy right now (Workers AI is out of capacity). " +
  "Please try again in a minute, or pick another model in Settings.";

/** The chosen model first, then each fallback it isn't already. */
export function fallbackChain(primary: string, fallbacks: readonly string[]) {
  return [primary, ...fallbacks.filter((id) => id !== primary)];
}

/** Every model the AI SDK providers in use build today. */
type ModelObject = Extract<LanguageModel, { specificationVersion: "v4" }>;

/**
 * One model that answers with the first of `ids` that has capacity. Only a
 * call that fails before streaming falls through; anything else is thrown
 * as is. The AI SDK still retries the whole chain with backoff on top.
 */
export function withCapacityFallback(
  ids: readonly string[],
  build: (id: string) => ModelObject,
  onFallback?: (from: string, to: string) => void
): ModelObject {
  const [primaryId, ...rest] = ids;
  if (primaryId === undefined) throw new Error("No model to fall back from");
  const primary = build(primaryId);
  if (rest.length === 0) return primary;

  async function attempt<T>(call: (model: ModelObject) => PromiseLike<T>) {
    let lastError: unknown;
    for (const [index, id] of ids.entries()) {
      try {
        // oxlint-disable-next-line no-await-in-loop -- one model at a time, by design
        return await call(index === 0 ? primary : build(id));
      } catch (error) {
        if (!isCapacityError(error)) throw error;
        lastError = error;
        const next = ids[index + 1];
        if (next !== undefined) onFallback?.(id, next);
      }
    }
    throw lastError;
  }

  // Reported as the primary, so usage and logs name the model the user chose.
  return {
    specificationVersion: "v4",
    provider: primary.provider,
    modelId: primary.modelId,
    supportedUrls: primary.supportedUrls,
    doGenerate: (options) => attempt((model) => model.doGenerate(options)),
    doStream: (options) => attempt((model) => model.doStream(options))
  };
}
