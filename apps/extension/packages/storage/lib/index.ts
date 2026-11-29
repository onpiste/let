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
  type TaskMetrics
} from "./chat/types";

// =============================================================================
// Constants - Application-wide constants
// =============================================================================
export {
  API_URL,
  APP_ROUTES,
  AUTO_SUMMARY_PROMPT,
  HTTP_HEADERS
} from "./constants";

// =============================================================================
// Prompt - Favorite prompts management (from unified storage)
// =============================================================================
export type {
  FavoritePrompt,
  FavoritePromptsStorage,
  FavoritesStorage
} from "./unified/appSettings";
export { default as favoritesStorage } from "./unified/appSettings";

// =============================================================================
// Services - Business logic services
// =============================================================================

// Auth Sync Service
export { AuthSyncService, authSyncService } from "./services/authSyncService";
export {
  ExtensionConfigSyncService,
  extensionConfigSyncService
} from "./services/extensionConfigSyncService";
// Cot: the user's model
export {
  COT_MODEL_NAME,
  type CotModelConfig,
  cotModelConfig,
  type CotModelRole
} from "./services/cotModel";
export type {
  CurrentUsage,
  LimitCheckResult,
  UsageLimits,
  UsagePrecheck
} from "./services/usageLimitsService";
// Usage Limits Service
export {
  UsageLimitsService,
  usageLimitsService
} from "./services/usageLimitsService";
// Usage Sync Service
export {
  UsageSyncService,
  usageSyncService
} from "./services/usageSyncService";

// =============================================================================
// Firewall Settings (from unified storage)
// General Settings (from unified storage)
export type {
  CustomCommand as GeneralCustomCommand,
  DomainPrompt,
  FirewallConfig,
  FirewallStorage,
  GeneralSettingsConfig,
  SupportedLanguageCode,
  SupportedUILanguageCode,
  UnifiedAppSettings
} from "./unified/appSettings";
export {
  appSettingsStore,
  DEFAULT_FIREWALL_SETTINGS,
  DEFAULT_GENERAL_SETTINGS,
  firewallStore,
  generalSettingsStore,
  SUPPORTED_LANGUAGES,
  SUPPORTED_UI_LANGUAGES
} from "./unified/appSettings";
