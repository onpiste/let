// The extension's chrome.storage stores and its Runlet sign-in.

export type { ExtensionAuthStorage } from "./auth/extensionAuth";
export { extensionAuthStore } from "./auth/extensionAuth";
export type { ExtensionAuthData, UserProfile } from "./auth/types";
export type { BaseStorage, StorageConfig, ValueOrUpdate } from "./base/types";
export { API_URL, APP_ROUTES, AUTO_SUMMARY_PROMPT } from "./constants";
export { AuthSyncService, authSyncService } from "./services/authSyncService";
export type {
  CustomCommand as GeneralCustomCommand,
  DomainPrompt,
  FirewallConfig,
  GeneralSettingsConfig
} from "./unified/appSettings";
export {
  DEFAULT_FIREWALL_SETTINGS,
  DEFAULT_GENERAL_SETTINGS,
  firewallStore,
  generalSettingsStore
} from "./unified/appSettings";
