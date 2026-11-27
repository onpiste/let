// TabReference - Only for browser tabs
export interface TabReference {
  id: number;
  title: string;
  url: string;
  favIconUrl?: string;
}

// IntegrationSuggestion - For integration shortcuts (Notion, Slack, etc.)
export interface IntegrationSuggestion {
  id: string; // Unique identifier like 'notion', 'slack', 'google-drive'
  title: string;
  description?: string;
  emoji?: string; // Emoji icon
  type: "integration";
}

// CommandSuggestion - For custom commands
export interface CommandSuggestion {
  id: string; // Command ID
  command: string; // Command text (e.g., "@summarize")
  description?: string; // Command description
  type: "command";
}

// Union type for all suggestion items
export type SuggestionItem =
  | (TabReference & { type: "tab" })
  | IntegrationSuggestion
  | CommandSuggestion;
