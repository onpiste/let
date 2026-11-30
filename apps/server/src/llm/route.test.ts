import { generateText, streamText } from "ai";
import { convertArrayToReadableStream, MockLanguageModelV3 } from "ai/test";
import { describe, expect, it } from "vitest";

import { BadRequest, toCallOptions } from "./request";
import { completionBody, completionMeta, completionStream } from "./response";

const usage = {
  inputTokens: { total: 11, noCache: 11, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 7, text: 7, reasoning: 0 }
};
const tools = [
  {
    type: "function",
    function: {
      name: "click_element",
      parameters: { type: "object", properties: { index: { type: "number" } } }
    }
  }
];

function textModel() {
  return new MockLanguageModelV3({
    doGenerate: {
      content: [{ type: "text", text: "Hello" }],
      finishReason: { unified: "stop", raw: "stop" },
      usage,
      warnings: []
    }
  });
}

/** Runs a request body the way route.ts does, without the stream branch. */
async function complete(body: unknown, model = textModel()) {
  const { options } = toCallOptions(body);
  const result = await generateText({ model, ...options });
  return { model, body: completionBody(completionMeta("m"), result) };
}

async function readEvents(stream: ReadableStream<Uint8Array>) {
  const text = await new Response(stream).text();
  return text
    .split("\n\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => line.slice("data: ".length));
}

describe("LLM route (OpenAI Chat Completions)", () => {
  it("answers text, keeping system messages and options", async () => {
    const { model, body } = await complete({
      messages: [
        { role: "system", content: "Be brief" },
        { role: "user", content: "Hi" }
      ],
      temperature: 0.2,
      max_tokens: 50
    });
    expect(body.choices[0]?.message.content).toBe("Hello");
    expect(body.choices[0]?.finish_reason).toBe("stop");
    expect(body.usage.total_tokens).toBe(18);
    const call = model.doGenerateCalls[0];
    expect(call?.prompt[0]?.role).toBe("system");
    expect(call?.temperature).toBe(0.2);
    expect(call?.maxOutputTokens).toBe(50);
  });

  it("returns tool calls and accepts their results", async () => {
    const model = new MockLanguageModelV3({
      doGenerate: {
        content: [
          {
            type: "tool-call",
            toolCallId: "call_1",
            toolName: "click_element",
            input: '{"index":3}'
          }
        ],
        finishReason: { unified: "tool-calls", raw: "tool_calls" },
        usage,
        warnings: []
      }
    });
    const { body } = await complete(
      { messages: [{ role: "user", content: "click" }], tools },
      model
    );
    const call = body.choices[0]?.message.tool_calls?.[0];
    expect(body.choices[0]?.finish_reason).toBe("tool_calls");
    expect(call?.function.name).toBe("click_element");
    expect(JSON.parse(call?.function.arguments ?? "")).toEqual({ index: 3 });

    const next = textModel();
    await complete(
      {
        messages: [
          { role: "user", content: "click" },
          body.choices[0]?.message,
          { role: "tool", tool_call_id: "call_1", content: "clicked" }
        ],
        tools
      },
      next
    );
    const last = next.doGenerateCalls[0]?.prompt.at(-1);
    expect(last?.role).toBe("tool");
    expect(JSON.stringify(last?.content)).toContain("click_element");
  });

  it("streams text and usage as chunks ending in [DONE]", async () => {
    const model = new MockLanguageModelV3({
      doStream: {
        stream: convertArrayToReadableStream([
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t" },
          { type: "text-delta", id: "t", delta: "Hel" },
          { type: "text-delta", id: "t", delta: "lo" },
          { type: "text-end", id: "t" },
          {
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage
          }
        ])
      }
    });
    const { options, includeUsage } = toCallOptions({
      messages: [{ role: "user", content: "Hi" }],
      stream: true,
      stream_options: { include_usage: true }
    });
    const result = streamText({ model, ...options });
    const events = await readEvents(
      completionStream(
        completionMeta("m"),
        result.fullStream,
        includeUsage,
        () => {}
      )
    );
    expect(events.at(-1)).toBe("[DONE]");
    // Trust boundary: our own chunks, parsed back for the assertions.
    const chunks = events.slice(0, -1).map(
      (event) =>
        JSON.parse(event) as {
          choices: { delta: { content?: string } }[];
          usage?: { prompt_tokens: number };
        }
    );
    const text = chunks.map((c) => c.choices[0]?.delta.content ?? "").join("");
    expect(text).toBe("Hello");
    expect(chunks.at(-1)?.usage?.prompt_tokens).toBe(11);
  });

  it("asks for JSON when response_format wants it", () => {
    const { options } = toCallOptions({
      messages: [{ role: "user", content: "Hi" }],
      response_format: { type: "json_object" }
    });
    expect(options.messages[0]?.role).toBe("system");
    expect(JSON.stringify(options.messages[0]?.content)).toContain("JSON");
  });

  it("rejects a body without messages", () => {
    expect(() => toCallOptions({})).toThrow(BadRequest);
  });
});
