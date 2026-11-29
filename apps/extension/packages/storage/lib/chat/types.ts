export enum Actors {
  SYSTEM = "system",
  USER = "user",
  PLANNER = "planner",
  NAVIGATOR = "navigator"
}

export interface Message {
  actor: Actors;
  content: string;
  timestamp: number; // Unix timestamp in milliseconds
  type?: "text" | "metrics" | "scraper"; // Message type discriminator for special messages
  metrics?: TaskMetrics; // Optional metrics data attached to the message
  scraperData?: {
    tabId: number;
    intent?: string;
  }; // Optional scraper data for scraper type messages
}

export interface ChatMessage extends Message {
  id: string; // Unique ID for each message
}

export interface TaskMetrics {
  executionTimeMs: number;
  totalTokens: number;
  promptTokens: number;
  completionTokens: number;
}

export interface ChatSessionMetadata {
  id: string;
  title: string;
  createdAt: number; // Unix timestamp in milliseconds
  updatedAt: number; // Unix timestamp in milliseconds
  messageCount: number;
  url?: string; // URL where the session was created
  taskMetrics?: TaskMetrics; // Task execution metrics
}

// ChatSession is the full conversation history displayed in the Sidepanel
export interface ChatSession extends ChatSessionMetadata {
  messages: ChatMessage[];
}

// ChatAgentStepHistory is the history of the every step of the agent
export interface ChatAgentStepHistory {
  task: string;
  history: string;
  timestamp: number; // Unix timestamp in milliseconds
}

export interface ChatHistoryStorage {
  // Get all chat sessions (with empty message arrays for listing)
  getAllSessions: () => Promise<ChatSession[]>;

  // Clear all chat sessions and messages
  clearAllSessions: () => Promise<void>;

  // Get only session metadata (for efficient listing)
  getSessionsMetadata: () => Promise<ChatSessionMetadata[]>;

  // Get a specific chat session with its messages
  getSession: (sessionId: string) => Promise<ChatSession | null>;

  // Create a new chat session
  createSession: (title: string, url?: string) => Promise<ChatSession>;

  // Update an existing chat session
  updateTitle: (
    sessionId: string,
    title: string
  ) => Promise<ChatSessionMetadata>;

  // Delete a chat session
  deleteSession: (sessionId: string) => Promise<void>;

  // Add a message to a chat session
  addMessage: (sessionId: string, message: Message) => Promise<ChatMessage>;

  // Delete a message from a chat session
  deleteMessage: (sessionId: string, messageId: string) => Promise<void>;

  // Store the history of the agent's state
  storeAgentStepHistory: (
    sessionId: string,
    task: string,
    history: string
  ) => Promise<void>;

  // Load the history of the agent's state
  loadAgentStepHistory: (
    sessionId: string
  ) => Promise<ChatAgentStepHistory | null>;

  // Update task execution metrics for a session
  updateSessionMetrics: (
    sessionId: string,
    metrics: TaskMetrics
  ) => Promise<void>;

  // Find an identical recent session by URL and content criteria
  findIdenticalRecentSession: (
    url: string,
    timeWindowMs: number
  ) => Promise<{ sessionId: string; metadata: ChatSessionMetadata } | null>;

  // Find the most recent session by URL (regardless of content)
  findMostRecentSessionByUrl: (url: string) => Promise<ChatSession | null>;

  // Replace/clear messages in an existing session
  replaceSessionMessages: (sessionId: string) => Promise<void>;
}
