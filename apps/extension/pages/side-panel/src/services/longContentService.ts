import { nanoAiService } from "@onpiste/storage";
import type {
  PageContentPayload,
  PageContentSourceType,
  TranscriptSegment,
} from "../types/pageContent";
import { directLLMService, type StreamingResponse, type TokenUsage } from "./directLLMService";

const ESTIMATED_CHARS_PER_TOKEN = 4;
const SINGLE_PASS_CHAR_THRESHOLD = 48_000;
const SUMMARY_CHUNK_TARGET_CHARS = 7_200;
const ASK_CHUNK_TARGET_CHARS = 4_800;
const ASK_CONTEXT_MAX_CHARS = 24_000;
const SUMMARY_REDUCE_INPUT_MAX_CHARS = 32_000;
const ASK_MAX_SELECTED_CHUNKS = 6;
const MIN_RELEVANCE_SCORE = 4;

const SENTENCE_BOUNDARY_REGEX = /(?<=[.!?。！？])\s+/u;
const TRANSCRIPT_LINE_REGEX = /^\[(.+?)\]\s*(.+)$/;
const CONTEXT_LENGTH_PATTERNS = [
  "maximum context length",
  "context_length_exceeded",
  "context window",
  "too many tokens",
  "prompt is too long",
  "input is too long",
  "context limit",
  "exceeds token limit",
];
const CJK_SEQUENCE_REGEX =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2,}/gu;
const TERM_REGEX = /[\p{L}\p{N}]{2,}/gu;

export type LongContentMode = "summary" | "ask";

interface NormalizedUnit {
  label: string;
  text: string;
}

export interface PreparedChunk {
  id: string;
  index: number;
  label: string;
  content: string;
  rawText: string;
  estimatedTokens: number;
  normalizedText: string;
}

interface NormalizedSource {
  cacheKey: string;
  title: string;
  url: string;
  sourceType: PageContentSourceType;
  content: string;
  estimatedTokens: number;
  units: NormalizedUnit[];
}

export interface PreparedContext {
  cacheKey: string;
  mode: LongContentMode;
  title: string;
  url: string;
  sourceType: PageContentSourceType;
  content: string;
  estimatedTokens: number;
  chunks: PreparedChunk[];
}

interface RankedChunk extends PreparedChunk {
  score: number;
}

interface StreamingTaskOptions {
  pageData: PageContentPayload;
  useLLM: boolean;
  signal?: AbortSignal;
  onProgress?: (message: string) => void;
}

interface SummaryTaskOptions extends StreamingTaskOptions {
  customPrompt?: string;
}

interface AskTaskOptions extends StreamingTaskOptions {
  question: string;
}

interface CollectedStreamResult {
  content: string;
  tokenUsage?: TokenUsage;
}

function estimateTokens(text: string): number {
  return Math.ceil(text.length / ESTIMATED_CHARS_PER_TOKEN);
}

function createCacheKey(pageData: PageContentPayload): string {
  return `${pageData.url}::${hashString(pageData.content)}`;
}

function hashString(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function normalizeSearchText(text: string): string {
  return normalizeWhitespace(text).toLowerCase();
}

function createCjkTerms(text: string): string[] {
  const sequences = text.match(CJK_SEQUENCE_REGEX) ?? [];
  const terms: string[] = [];

  for (const sequence of sequences) {
    if (sequence.length <= 4) {
      terms.push(sequence);
      continue;
    }

    for (let index = 0; index < sequence.length - 1; index += 1) {
      terms.push(sequence.slice(index, index + 2));
    }
  }

  return terms;
}

function extractSearchTerms(text: string): string[] {
  const normalized = normalizeSearchText(text);
  const terms = normalized.match(TERM_REGEX) ?? [];
  return [...new Set([...terms, ...createCjkTerms(normalized)])].filter((term) => term.length >= 2);
}

function combineContent(title: string, label: string, rawText: string): string {
  return [`Title: ${title}`, label, rawText].filter(Boolean).join("\n\n");
}

function parseTranscriptLines(content: string): TranscriptSegment[] {
  const lines = content.split("\n");
  const segments: TranscriptSegment[] = [];

  for (const line of lines) {
    const match = line.match(TRANSCRIPT_LINE_REGEX);
    if (!match) {
      continue;
    }

    const [, startLabel, text] = match;
    const normalizedText = text.trim();
    if (!normalizedText) {
      continue;
    }
    segments.push({ startLabel, text: normalizedText });
  }

  return segments;
}

function splitParagraphText(content: string): string[] {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);

  if (paragraphs.length > 0) {
    return paragraphs;
  }

  return content
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitBySentence(text: string): string[] {
  const sentences = text
    .split(SENTENCE_BOUNDARY_REGEX)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  return sentences.length > 0 ? sentences : [text];
}

function chunkTextWithFallback(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) {
    return [text];
  }

  const sentences = splitBySentence(text);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }

    if (current) {
      chunks.push(current);
    }

    if (sentence.length <= maxChars) {
      current = sentence;
      continue;
    }

    for (let index = 0; index < sentence.length; index += maxChars) {
      chunks.push(sentence.slice(index, index + maxChars).trim());
    }
    current = "";
  }

  if (current) {
    chunks.push(current);
  }

  return chunks.filter(Boolean);
}

function normalizeWebpageUnits(pageData: PageContentPayload): NormalizedUnit[] {
  const paragraphs = splitParagraphText(pageData.content);
  const units: NormalizedUnit[] = [];

  for (const paragraph of paragraphs) {
    const label = paragraph.startsWith("#") ? "Section" : "";
    if (paragraph.length <= SUMMARY_CHUNK_TARGET_CHARS) {
      units.push({ label, text: paragraph });
      continue;
    }

    const sentenceChunks = chunkTextWithFallback(paragraph, ASK_CHUNK_TARGET_CHARS);
    for (const sentenceChunk of sentenceChunks) {
      units.push({ label, text: sentenceChunk });
    }
  }

  return units.length > 0 ? units : [{ label: "Content", text: pageData.content }];
}

function normalizeTranscriptUnits(pageData: PageContentPayload): NormalizedUnit[] {
  const segments = pageData.segments?.length
    ? pageData.segments
    : parseTranscriptLines(pageData.content);

  if (segments.length === 0) {
    return normalizeWebpageUnits(pageData);
  }

  return segments.map((segment) => ({
    label: segment.startLabel,
    text: segment.text,
  }));
}

function combineUnitsIntoChunks(
  source: NormalizedSource,
  targetChars: number,
  includeTimeRange: boolean,
): PreparedChunk[] {
  const chunks: PreparedChunk[] = [];
  let currentUnits: NormalizedUnit[] = [];
  let currentLength = 0;

  const flushChunk = () => {
    if (currentUnits.length === 0) {
      return;
    }

    const firstLabel = currentUnits[0]?.label || "Chunk";
    const lastLabel = currentUnits[currentUnits.length - 1]?.label || firstLabel;
    const rangeLabel =
      includeTimeRange && firstLabel && lastLabel
        ? `[${firstLabel}${firstLabel === lastLabel ? "" : `-${lastLabel}`}]`
        : firstLabel || `Section ${chunks.length + 1}`;
    const rawText = currentUnits
      .map((unit) => (includeTimeRange ? `[${unit.label}] ${unit.text}` : unit.text))
      .join("\n");
    const content = combineContent(source.title, rangeLabel, rawText);

    chunks.push({
      id: `${source.cacheKey}:${chunks.length}`,
      index: chunks.length,
      label: rangeLabel,
      content,
      rawText,
      estimatedTokens: estimateTokens(content),
      normalizedText: normalizeSearchText(`${rangeLabel} ${rawText}`),
    });

    currentUnits = [];
    currentLength = 0;
  };

  for (const unit of source.units) {
    const candidateLength = currentLength + unit.text.length + unit.label.length + 4;
    if (candidateLength > targetChars && currentUnits.length > 0) {
      flushChunk();
    }

    if (unit.text.length > targetChars && !includeTimeRange) {
      const pieces = chunkTextWithFallback(unit.text, targetChars);
      for (const piece of pieces) {
        currentUnits.push({ label: unit.label, text: piece });
        flushChunk();
      }
      continue;
    }

    currentUnits.push(unit);
    currentLength += unit.text.length + unit.label.length + 4;
  }

  flushChunk();

  return chunks;
}

function buildPreparedContext(
  source: NormalizedSource,
  mode: LongContentMode,
  targetChars: number,
): PreparedContext {
  const includeTimeRange = source.sourceType === "youtube-transcript";
  return {
    cacheKey: `${source.cacheKey}:${mode}:${targetChars}`,
    mode,
    title: source.title,
    url: source.url,
    sourceType: source.sourceType,
    content: source.content,
    estimatedTokens: source.estimatedTokens,
    chunks: combineUnitsIntoChunks(source, targetChars, includeTimeRange),
  };
}

function isContextLengthError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const normalized = message.toLowerCase();
  return CONTEXT_LENGTH_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function shrinkText(text: string, ratio = 0.7): string {
  const nextLength = Math.max(Math.floor(text.length * ratio), Math.floor(text.length / 2));
  return `${text.slice(0, nextLength).trim()}\n\n[Content truncated to fit model limits]`;
}

function mergeTokenUsage(
  total: TokenUsage | undefined,
  next: TokenUsage | undefined,
): TokenUsage | undefined {
  if (!total && !next) {
    return undefined;
  }

  return {
    promptTokens: (total?.promptTokens || 0) + (next?.promptTokens || 0),
    completionTokens: (total?.completionTokens || 0) + (next?.completionTokens || 0),
  };
}

function rankChunks(chunks: PreparedChunk[], question: string, title: string): RankedChunk[] {
  const questionTerms = extractSearchTerms(question);
  const normalizedQuestion = normalizeSearchText(question);
  const normalizedTitle = normalizeSearchText(title);

  return chunks
    .map((chunk) => {
      let score = 0;

      for (const term of questionTerms) {
        if (chunk.normalizedText.includes(term)) {
          score += chunk.label.includes(term) ? 5 : 3;
        }

        if (normalizedTitle.includes(term)) {
          score += 1;
        }
      }

      if (normalizedQuestion.length >= 4 && chunk.normalizedText.includes(normalizedQuestion)) {
        score += 8;
      }

      if (chunk.label.startsWith("[") && chunk.label.length > 4) {
        score += 1;
      }

      return {
        ...chunk,
        score,
      };
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      return left.index - right.index;
    });
}

function selectChunksWithinBudget(rankedChunks: RankedChunk[]): RankedChunk[] {
  const selected: RankedChunk[] = [];
  let totalChars = 0;

  for (const chunk of rankedChunks) {
    if (selected.length >= ASK_MAX_SELECTED_CHUNKS) {
      break;
    }

    if (selected.length > 0 && totalChars + chunk.content.length > ASK_CONTEXT_MAX_CHARS) {
      continue;
    }

    selected.push(chunk);
    totalChars += chunk.content.length;
  }

  return selected.sort((left, right) => left.index - right.index);
}

function buildAskContext(
  pageData: PageContentPayload,
  selectedChunks: RankedChunk[],
  lowRelevance: boolean,
): string {
  const header = [`Title: ${pageData.title}`, `URL: ${pageData.url}`];
  const instruction = lowRelevance
    ? "Relevant excerpts were weakly matched. If the excerpts are insufficient, explicitly say so."
    : "Use only the relevant excerpts below when answering.";
  const excerpts = selectedChunks
    .map((chunk, index) => `Excerpt ${index + 1} ${chunk.label}\n${chunk.rawText}`)
    .join("\n\n---\n\n");

  return `${header.join("\n")}\n\n${instruction}\n\nRelevant excerpts:\n${excerpts}`;
}

function buildChunkSummaryPrompt(basePrompt?: string): string {
  const prefix = basePrompt?.trim() || "Summarize the provided content clearly and concisely.";
  return `${prefix}

This is one section of a longer source. Summarize only this section in under 180 words.
Preserve critical facts, names, steps, and timestamps when present.
Do not mention missing context or speculate beyond this section.`;
}

function buildReducePrompt(basePrompt?: string): string {
  const prefix = basePrompt?.trim() || "Summarize the provided content clearly and concisely.";
  return `${prefix}

You are combining section summaries from a longer source.
Produce one coherent final summary, merge duplicates, preserve chronology, and keep important timestamps when they matter.
Do not mention chunking, sections, or the summarization process.`;
}

export function prepareLongContentContext(
  pageData: PageContentPayload,
  mode: LongContentMode,
): PreparedContext {
  const sourceType: PageContentSourceType =
    pageData.sourceType ||
    (pageData.url.includes("youtube.com") ? "youtube-transcript" : "webpage");
  const normalizedSource: NormalizedSource = {
    cacheKey: createCacheKey(pageData),
    title: pageData.title || "Untitled",
    url: pageData.url || "",
    sourceType,
    content: pageData.content,
    estimatedTokens: estimateTokens(pageData.content),
    units:
      sourceType === "youtube-transcript"
        ? normalizeTranscriptUnits(pageData)
        : normalizeWebpageUnits(pageData),
  };

  const targetChars = mode === "summary" ? SUMMARY_CHUNK_TARGET_CHARS : ASK_CHUNK_TARGET_CHARS;
  return buildPreparedContext(normalizedSource, mode, targetChars);
}

class LongContentService {
  private normalizedCache = new Map<string, NormalizedSource>();
  private preparedCache = new Map<string, PreparedContext>();

  private getNormalizedSource(pageData: PageContentPayload): NormalizedSource {
    const cacheKey = createCacheKey(pageData);
    const cached = this.normalizedCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const sourceType: PageContentSourceType =
      pageData.sourceType ||
      (pageData.url.includes("youtube.com") ? "youtube-transcript" : "webpage");
    const normalizedSource: NormalizedSource = {
      cacheKey,
      title: pageData.title || "Untitled",
      url: pageData.url || "",
      sourceType,
      content: pageData.content,
      estimatedTokens: estimateTokens(pageData.content),
      units:
        sourceType === "youtube-transcript"
          ? normalizeTranscriptUnits(pageData)
          : normalizeWebpageUnits(pageData),
    };
    this.normalizedCache.set(cacheKey, normalizedSource);
    return normalizedSource;
  }

  private getPreparedContext(pageData: PageContentPayload, mode: LongContentMode): PreparedContext {
    const source = this.getNormalizedSource(pageData);
    const targetChars = mode === "summary" ? SUMMARY_CHUNK_TARGET_CHARS : ASK_CHUNK_TARGET_CHARS;
    const cacheKey = `${source.cacheKey}:${mode}:${targetChars}`;
    const cached = this.preparedCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const preparedContext = buildPreparedContext(source, mode, targetChars);
    this.preparedCache.set(cacheKey, preparedContext);
    return preparedContext;
  }

  private async collectStream(
    stream: AsyncIterable<StreamingResponse>,
    signal?: AbortSignal,
  ): Promise<CollectedStreamResult> {
    let content = "";
    let tokenUsage: TokenUsage | undefined;

    for await (const response of stream) {
      if (signal?.aborted) {
        throw new Error("Request cancelled");
      }
      content = response.content;
      tokenUsage = response.tokenUsage ?? tokenUsage;
    }

    return { content, tokenUsage };
  }

  private async collectNanoStream(
    stream: AsyncIterable<string>,
    signal?: AbortSignal,
  ): Promise<CollectedStreamResult> {
    let content = "";

    for await (const chunk of stream) {
      if (signal?.aborted) {
        throw new Error("Request cancelled");
      }
      content = chunk;
    }

    return { content };
  }

  private streamSummaryPass(
    content: string,
    customPrompt: string | undefined,
    useLLM: boolean,
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    if (useLLM) {
      return directLLMService.generateSummaryStreaming(content, customPrompt, signal);
    }

    return this.wrapNanoStream(
      nanoAiService.generatePageSummaryStreaming(content, customPrompt),
      signal,
    );
  }

  private streamAskPass(
    question: string,
    content: string,
    useLLM: boolean,
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    if (useLLM) {
      return directLLMService.generateAskQuestionStreaming(question, content, signal);
    }

    return this.wrapNanoStream(
      nanoAiService.askQuestionStreaming(question, content, signal),
      signal,
    );
  }

  private async *wrapNanoStream(
    stream: AsyncIterable<string>,
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    for await (const chunk of stream) {
      if (signal?.aborted) {
        throw new Error("Request cancelled");
      }
      yield { content: chunk };
    }
  }

  private async *streamWithRetry(
    factory: (contentOverride?: string) => AsyncIterable<StreamingResponse>,
    initialContent: string,
    signal?: AbortSignal,
  ): AsyncIterable<StreamingResponse> {
    let contentOverride: string | undefined;
    let attempts = 0;

    while (attempts < 2) {
      try {
        yield* factory(contentOverride);
        return;
      } catch (error) {
        if (!isContextLengthError(error) || attempts === 1) {
          throw error;
        }
        attempts += 1;
        contentOverride = shrinkText(contentOverride ?? initialContent);
        if (signal?.aborted) {
          throw new Error("Request cancelled");
        }
      }
    }
  }

  async *generateSummaryStreaming({
    pageData,
    customPrompt,
    useLLM,
    signal,
    onProgress,
  }: SummaryTaskOptions): AsyncIterable<StreamingResponse> {
    const preparedContext = this.getPreparedContext(pageData, "summary");

    if (pageData.content.length <= SINGLE_PASS_CHAR_THRESHOLD) {
      yield* this.streamWithRetry(
        (contentOverride) =>
          this.streamSummaryPass(contentOverride ?? pageData.content, customPrompt, useLLM, signal),
        pageData.content,
        signal,
      );
      return;
    }

    let aggregateUsage: TokenUsage | undefined;
    const chunkSummaries: string[] = [];

    let completedCount = 0;
    onProgress?.(`Analyzing long content in sections... (0/${preparedContext.chunks.length})`);

    const chunkResults = useLLM
      ? await Promise.all(
          preparedContext.chunks.map(async (chunk, index) => {
            if (signal?.aborted) {
              throw new Error("Request cancelled");
            }

            const result = await this.collectStream(
              this.streamSummaryPass(
                chunk.content,
                buildChunkSummaryPrompt(customPrompt),
                true,
                signal,
              ),
              signal,
            );

            completedCount += 1;
            onProgress?.(
              `Analyzing long content in sections... (${completedCount}/${preparedContext.chunks.length})`,
            );

            return { index, content: result.content, tokenUsage: result.tokenUsage };
          }),
        )
      : await (async () => {
          const results = [];
          for (let index = 0; index < preparedContext.chunks.length; index++) {
            if (signal?.aborted) {
              throw new Error("Request cancelled");
            }

            const chunk = preparedContext.chunks[index];
            const result = await this.collectNanoStream(
              nanoAiService.generatePageSummaryStreaming(
                chunk.content,
                buildChunkSummaryPrompt(customPrompt),
              ),
              signal,
            );

            completedCount += 1;
            onProgress?.(
              `Analyzing long content in sections... (${completedCount}/${preparedContext.chunks.length})`,
            );

            results.push({ index, content: result.content, tokenUsage: result.tokenUsage });
          }
          return results;
        })();

    chunkResults.sort((a, b) => a.index - b.index);

    for (const result of chunkResults) {
      aggregateUsage = mergeTokenUsage(aggregateUsage, result.tokenUsage);
      chunkSummaries.push(
        `Section ${result.index + 1} ${preparedContext.chunks[result.index]?.label}\n${result.content.slice(0, 1_200).trim()}`,
      );
    }

    let combinedSummaries = chunkSummaries.join("\n\n---\n\n");
    if (combinedSummaries.length > SUMMARY_REDUCE_INPUT_MAX_CHARS) {
      combinedSummaries = shrinkText(
        combinedSummaries,
        SUMMARY_REDUCE_INPUT_MAX_CHARS / combinedSummaries.length,
      );
    }

    const reduceContent = `Title: ${pageData.title}\nURL: ${pageData.url}\n\nSection summaries:\n${combinedSummaries}`;
    onProgress?.("Combining section summaries...");

    for await (const response of this.streamWithRetry(
      (contentOverride) =>
        this.streamSummaryPass(
          contentOverride ?? reduceContent,
          buildReducePrompt(customPrompt),
          useLLM,
          signal,
        ),
      reduceContent,
      signal,
    )) {
      yield {
        content: response.content,
        tokenUsage: response.tokenUsage
          ? mergeTokenUsage(aggregateUsage, response.tokenUsage)
          : undefined,
      };
    }
  }

  async *generateAskStreaming({
    question,
    pageData,
    useLLM,
    signal,
    onProgress,
  }: AskTaskOptions): AsyncIterable<StreamingResponse> {
    const preparedContext = this.getPreparedContext(pageData, "ask");

    if (pageData.content.length <= SINGLE_PASS_CHAR_THRESHOLD) {
      yield* this.streamWithRetry(
        (contentOverride) =>
          this.streamAskPass(question, contentOverride ?? pageData.content, useLLM, signal),
        pageData.content,
        signal,
      );
      return;
    }

    onProgress?.("Searching relevant sections...");
    const rankedChunks = rankChunks(preparedContext.chunks, question, preparedContext.title);
    const selectedChunks = selectChunksWithinBudget(rankedChunks);
    const lowRelevance =
      selectedChunks.length === 0 || (selectedChunks[0]?.score ?? 0) < MIN_RELEVANCE_SCORE;
    const askContext = buildAskContext(pageData, selectedChunks, lowRelevance);
    const finalQuestion = `${question}\n\nOnly use the supplied excerpts. If they are insufficient, explicitly say so.`;

    yield* this.streamWithRetry(
      (contentOverride) =>
        this.streamAskPass(finalQuestion, contentOverride ?? askContext, useLLM, signal),
      askContext,
      signal,
    );
  }
}

export const longContentService = new LongContentService();
export { isContextLengthError, rankChunks, selectChunksWithinBudget };
