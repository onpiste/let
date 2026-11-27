// Default prompt for summary
const DEFAULT_SUMMARY_PROMPT =
  "Please provide a comprehensive summary of this webpage content, highlighting the main topics, key information, and important details. Make sure the summary is concise and easy to understand. less than 1000 words.";

// Export function to get default summary prompt
export function getDefaultSummaryPrompt(): string {
  return DEFAULT_SUMMARY_PROMPT;
}
