// =============================================================================
// Auth - Authentication and authorization
// =============================================================================
export { AuthenticationRequiredError, AuthGuard } from "./auth/authGuard";
export type { ExtensionAuthStorage } from "./auth/extensionAuth";
export { extensionAuthStore } from "./auth/extensionAuth";
export type { ExtensionAuthData, UserProfile } from "./auth/types";
export { DEFAULT_AUTH_DATA } from "./auth/types";

// =============================================================================
// Base Types - Core storage types and utilities
// =============================================================================
export type { BaseStorage, StorageConfig, ValueOrUpdate } from "./base/types";
export { chatHistoryStore } from "./chat/history";
// =============================================================================
// Chat - Chat history and messaging
// =============================================================================
export {
  Actors,
  type ChatAgentStepHistory,
  type ChatHistoryStorage,
  type ChatMessage,
  type ChatSession,
  type ChatSessionMetadata,
  type Message,
  type TaskMetrics,
} from "./chat/types";

// =============================================================================
// Constants - Application-wide constants
// =============================================================================
export { API_URL, APP_ROUTES, HTTP_HEADERS } from "./constants";

// =============================================================================
// Profile - User profile management
// =============================================================================
export type { LocalUserProfile, UserStorage } from "./profile/user";
export { DEFAULT_USER_PROFILE, userStore } from "./profile/user";

// =============================================================================
// Prompt - Favorite prompts management (from unified storage)
// =============================================================================
export type {
  FavoritePrompt,
  FavoritePromptsStorage,
  FavoritesStorage,
} from "./unified/appSettings";
export { default as favoritesStorage } from "./unified/appSettings";

// =============================================================================
// Services - Business logic services
// =============================================================================

// Auth Sync Service
export { AuthSyncService, authSyncService } from "./services/authSyncService";
export type { CustomCommand } from "./services/customCommandService";
// Custom Command Service
export { CustomCommandService } from "./services/customCommandService";
export {
  ExtensionConfigSyncService,
  extensionConfigSyncService,
} from "./services/extensionConfigSyncService";
export type { FeedbackPayload, FeedbackResponse } from "./services/feedbackService";
// Feedback Service
export { submitGeneralFeedback, submitMessageFeedback } from "./services/feedbackService";
// Gateway Service
export { GatewayService, gatewayService } from "./services/gatewayService";
export type { LogseqSyncResult } from "./services/logseqService";
// Logseq Service
export { LogseqService } from "./services/logseqService";
// Model Configuration Service
export {
  ModelConfigurationService,
  modelConfigurationService,
} from "./services/modelConfigurationService";
export type { NanoAiParams, NanoAiSession } from "./services/nanoAiService";
// Nano AI Service
export { NanoAiService, nanoAiService } from "./services/nanoAiService";
export type { NotionSyncResult, ScraperTableData } from "./services/notion";
// Notion Service
export { NotionService } from "./services/notion";
// Summary Service
export { SummaryService, summaryService } from "./services/summaryService";
export type {
  CurrentUsage,
  LimitCheckResult,
  UsageLimits,
  UsagePrecheck,
} from "./services/usageLimitsService";
// Usage Limits Service
export { UsageLimitsService, usageLimitsService } from "./services/usageLimitsService";
// Usage Sync Service
export { UsageSyncService, usageSyncService } from "./services/usageSyncService";
// Summary Prompts Utils
export { getDefaultSummaryPrompt } from "./utils/summaryPrompts";

// =============================================================================
// Settings - Configuration settings for various features
// =============================================================================

// Agent Models Settings
export type { AgentModelRecord, AgentModelStorage, ModelConfig } from "./settings/agentModels";
export { agentModelStore } from "./settings/agentModels";
// LLM Providers Settings
export type { LLMKeyRecord, LLMProviderStorage, ProviderConfig } from "./settings/llmProviders";
export {
  GATEWAY_PROVIDER_ID,
  getDefaultAgentModelParams,
  getDefaultDisplayNameFromProviderId,
  getDefaultProviderConfig,
  getProviderTypeByProviderId,
  isSystemProvider,
  llmProviderStore,
} from "./settings/llmProviders";
// Speech to Text Settings
export type {
  SpeechToTextModelConfig,
  SpeechToTextRecord,
  SpeechToTextStorage,
} from "./settings/speechToText";
export { speechToTextModelStore } from "./settings/speechToText";
// Settings Types (enums and constants)
export {
  AgentNameEnum,
  llmProviderModelNames,
  llmProviderParameters,
  ProviderTypeEnum,
  UseCaseEnum,
} from "./settings/types";
// =============================================================================
// TRPC - TRPC client for API communication
// =============================================================================
export { createTRPCClient, initializeTRPCClient, trpcClient, updateTRPCToken } from "./trpc/client";
// Analytics Settings (from unified storage)
// Firewall Settings (from unified storage)
// General Settings (from unified storage)
// Notion Settings (from unified storage)
export type {
  AnalyticsSettingsConfig,
  AnalyticsSettingsStorage,
  CustomCommand as GeneralCustomCommand,
  DomainPrompt,
  FirewallConfig,
  FirewallStorage,
  GeneralSettingsConfig,
  LogseqSettingsConfig,
  LogseqSettingsStorage,
  NotionSettingsConfig,
  NotionSettingsStorage,
  SupportedLanguageCode,
  SupportedUILanguageCode,
  UnifiedAppSettings,
} from "./unified/appSettings";
export {
  analyticsSettingsStore,
  appSettingsStore,
  DEFAULT_ANALYTICS_SETTINGS,
  DEFAULT_FIREWALL_SETTINGS,
  DEFAULT_GENERAL_SETTINGS,
  DEFAULT_LOGSEQ_SETTINGS,
  DEFAULT_NOTION_SETTINGS,
  firewallStore,
  generalSettingsStore,
  logseqSettingsStore,
  notionSettingsStore,
  SUPPORTED_LANGUAGES,
  SUPPORTED_UI_LANGUAGES,
} from "./unified/appSettings";
