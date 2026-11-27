import { describe, expect, it } from "vitest";
import {
  isContextLengthError,
  prepareLongContentContext,
  rankChunks,
  selectChunksWithinBudget,
} from "../../../../../pages/side-panel/src/services/longContentService";
import type { PageContentPayload } from "../../../../../pages/side-panel/src/types/pageContent";

function repeatSentence(sentence: string, count: number): string {
  return Array.from({ length: count }, () => sentence).join(" ");
}

describe("longContentService", () => {
  it("preserves transcript order and time labels when chunking YouTube transcripts", () => {
    const segments = [
      { startLabel: "00:00", text: repeatSentence("Intro to the topic.", 220) },
      { startLabel: "00:30", text: repeatSentence("Important setup details.", 220) },
      { startLabel: "01:00", text: repeatSentence("Retention strategy breakdown.", 220) },
      { startLabel: "01:30", text: repeatSentence("Summary and conclusions.", 220) },
    ];
    const pageData: PageContentPayload = {
      title: "Transcript Test",
      url: "https://www.youtube.com/watch?v=test",
      sourceType: "youtube-transcript",
      content: "",
      segments,
    };

    pageData.content = segments
      .map((segment) => `[${segment.startLabel}] ${segment.text}`)
      .join("\n");

    const prepared = prepareLongContentContext(pageData, "summary");
    const combinedTranscript = prepared.chunks.map((chunk) => chunk.rawText).join("\n");

    expect(prepared.chunks.length).toBeGreaterThan(1);
    expect(prepared.chunks[0]?.label).toContain("00:00");
    expect(combinedTranscript).toContain("[00:00]");
    expect(combinedTranscript).toContain("[00:30]");
    expect(combinedTranscript.indexOf("[00:00]")).toBeLessThan(
      combinedTranscript.indexOf("[00:30]"),
    );
  });

  it("splits oversized webpage content without dropping text", () => {
    const longParagraph = repeatSentence(
      "This paragraph explains the pricing migration path.",
      300,
    );
    const pageData: PageContentPayload = {
      title: "Web Content",
      url: "https://example.com/article",
      sourceType: "webpage",
      content: `${longParagraph}\n\n${longParagraph}\n\n${longParagraph}`,
    };

    const prepared = prepareLongContentContext(pageData, "ask");

    expect(prepared.chunks.length).toBeGreaterThan(1);
    expect(prepared.chunks.every((chunk) => chunk.rawText.trim().length > 0)).toBe(true);
    expect(prepared.chunks.map((chunk) => chunk.rawText).join(" ")).toContain("pricing migration");
  });

  it("ranks relevant chunks first and keeps selected context under budget", () => {
    const pageData: PageContentPayload = {
      title: "Growth Notes",
      url: "https://example.com/growth",
      sourceType: "webpage",
      content: [
        repeatSentence("Onboarding changes reduced activation friction for new users.", 80),
        repeatSentence(
          "Retention improved after the team added cancellation surveys and save offers.",
          90,
        ),
        repeatSentence(
          "Pricing experiments were delayed until Q4 because engineering was focused elsewhere.",
          90,
        ),
        repeatSentence("Weekly standups covered roadmap risks and operational tasks.", 90),
      ].join("\n\n"),
    };

    const prepared = prepareLongContentContext(pageData, "ask");
    const ranked = rankChunks(
      prepared.chunks,
      "What changed to improve retention?",
      pageData.title,
    );
    const selected = selectChunksWithinBudget(ranked);
    const totalChars = selected.reduce((sum, chunk) => sum + chunk.content.length, 0);

    expect(ranked[0]?.rawText).toContain("Retention improved");
    expect(selected.some((chunk) => chunk.rawText.includes("Retention improved"))).toBe(true);
    expect(totalChars).toBeLessThanOrEqual(24_000);
  });

  it("detects provider context-length errors", () => {
    expect(
      isContextLengthError(new Error("This model's maximum context length is 128000 tokens.")),
    ).toBe(true);
    expect(isContextLengthError(new Error("Authentication failed for provider"))).toBe(false);
  });
});
