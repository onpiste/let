import { APICallError, generateText, RetryError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { describe, expect, it } from "vitest";

import {
  fallbackChain,
  isCapacityError,
  outOfCapacity,
  withCapacityFallback
} from "./model-fallback";

// What workers-ai-provider throws for the binding's 3040 error.
function capacityError(model: string) {
  return new APICallError({
    message: "3040: Capacity temporarily exceeded, please try again.",
    url: `workers-ai:binding/run/${model}`,
    requestBodyValues: {},
    statusCode: 429,
    data: { workersAIErrorCode: 3040 }
  });
}

function busyModel(modelId: string) {
  return new MockLanguageModelV4({
    modelId,
    doGenerate: () => Promise.reject(capacityError(modelId))
  });
}

function answeringModel(modelId: string) {
  return new MockLanguageModelV4({
    modelId,
    doGenerate: {
      content: [{ type: "text", text: `from ${modelId}` }],
      finishReason: { unified: "stop", raw: "stop" },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 }
      },
      warnings: []
    }
  });
}

describe("withCapacityFallback", () => {
  it("answers from the next model when the first is out of capacity", async () => {
    const models = { a: busyModel("a"), b: answeringModel("b") };
    const model = withCapacityFallback(["a", "b"], (id) =>
      id === "a" ? models.a : models.b
    );

    const result = await generateText({ model, prompt: "hi", maxRetries: 0 });

    expect(result.text).toBe("from b");
    expect(model.modelId).toBe("a");
  });

  it("doesn't fall back on an error another model would hit too", async () => {
    const fallback = answeringModel("b");
    const primary = new MockLanguageModelV4({
      modelId: "a",
      doGenerate: () =>
        Promise.reject(
          new APICallError({
            message: "3036: daily limit",
            url: "workers-ai:binding/run/a",
            requestBodyValues: {},
            statusCode: 429,
            data: { workersAIErrorCode: 3036 }
          })
        )
    });
    const model = withCapacityFallback(["a", "b"], (id) =>
      id === "a" ? primary : fallback
    );

    await expect(
      generateText({ model, prompt: "hi", maxRetries: 0 })
    ).rejects.toThrow("daily limit");
    expect(fallback.doGenerateCalls).toHaveLength(0);
  });

  it("throws the last capacity error when every model is busy", async () => {
    const model = withCapacityFallback(["a", "b"], busyModel);

    await expect(
      generateText({ model, prompt: "hi", maxRetries: 0 })
    ).rejects.toSatisfy(isCapacityError);
  });
});

describe("outOfCapacity", () => {
  it("sees a capacity error through the AI SDK's retries", () => {
    const error = new RetryError({
      message: "Failed after 3 attempts.",
      reason: "maxRetriesExceeded",
      errors: [capacityError("a")]
    });

    expect(outOfCapacity(error)).toBe(true);
    expect(outOfCapacity(new Error("boom"))).toBe(false);
  });
});

describe("fallbackChain", () => {
  it("puts the chosen model first and doesn't repeat it", () => {
    expect(fallbackChain("b", ["a", "b", "c"])).toEqual(["b", "a", "c"]);
  });
});
