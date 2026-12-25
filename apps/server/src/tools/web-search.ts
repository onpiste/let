import { gemini, type GeminiKey } from "./gemini";

type GenerateResponse = {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: {
      groundingChunks?: { web?: { uri?: string; title?: string } }[];
      groundingSupports?: {
        segment?: { text?: string };
        groundingChunkIndices?: number[];
      }[];
    };
  }[];
};

/** An answer with the pages it came from. */
export type GroundedAnswer = {
  text: string;
  /** Numbered as Google does; null where a source isn't a web page. */
  sources: ({ uri: string; title: string } | null)[];
  /** Which source (an index into `sources`) backs up which text. */
  supports: { text: string; source: number }[];
};

const MAX_SOURCES = 8;

/** Answers `prompt` from a live Google Search, via Gemini's grounding. */
export async function groundedAnswer(
  env: Env,
  key: GeminiKey,
  prompt: string
): Promise<GroundedAnswer> {
  const result = await gemini<GenerateResponse>(
    env,
    key,
    `models/${env.GEMINI_SEARCH_MODEL}:generateContent`,
    {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }]
    }
  );
  const candidate = result.candidates?.[0];
  const grounding = candidate?.groundingMetadata;
  return {
    text: (candidate?.content?.parts ?? [])
      .map((p) => p.text ?? "")
      .join("")
      .trim(),
    sources: (grounding?.groundingChunks ?? []).map(({ web }) =>
      web?.uri ? { uri: web.uri, title: web.title ?? web.uri } : null
    ),
    supports: (grounding?.groundingSupports ?? []).flatMap((s) => {
      const source = s.groundingChunkIndices?.[0];
      return s.segment?.text && source !== undefined
        ? [{ text: s.segment.text, source }]
        : [];
    })
  };
}

/**
 * Answers `query` from a live Google Search and lists the pages the answer
 * came from, whichever model the user chats with.
 */
export async function searchWeb(env: Env, key: GeminiKey, query: string) {
  const answer = await groundedAnswer(env, key, query);
  const sources = answer.sources
    .filter((source) => source !== null)
    .slice(0, MAX_SOURCES)
    .map((w, i) => `[${i + 1}] ${w.title} — ${w.uri}`);
  if (!answer.text) return "The search returned nothing.";
  return sources.length
    ? `${answer.text}\n\nSources:\n${sources.join("\n")}`
    : answer.text;
}
