export type PageContentSourceType = "youtube-transcript" | "webpage";

export interface TranscriptSegment {
  startLabel: string;
  text: string;
}

export interface PageContentPayload {
  content: string;
  title: string;
  url: string;
  sourceType?: PageContentSourceType;
  segments?: TranscriptSegment[];
}
