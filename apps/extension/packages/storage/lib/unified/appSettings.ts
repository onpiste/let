import type { Mode } from "@onpiste/shared/lib/types/mode";
import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import type { BaseStorage } from "../base/types";

// =============================================================================
// General Settings Types
// =============================================================================

export const SUPPORTED_UI_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "zh_CN", name: "中文 (简体)" },
  { code: "zh_TW", name: "中文 (繁體)" },
  { code: "ja", name: "日本語" },
  { code: "ko", name: "한국어" },
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "de", name: "Deutsch" },
  { code: "it", name: "Italiano" },
  { code: "pt_BR", name: "Português (Brasil)" },
  { code: "ru", name: "Русский" },
  { code: "ar", name: "العربية" },
] as const;

export type SupportedUILanguageCode = (typeof SUPPORTED_UI_LANGUAGES)[number]["code"];

export const SUPPORTED_LANGUAGES = [
  { code: "zh-CN", name: "中文 (简体)" },
  { code: "en-US", name: "English" },
  { code: "ja-JP", name: "日本語" },
  { code: "ko-KR", name: "한국어" },
  { code: "es-ES", name: "Español" },
  { code: "fr-FR", name: "Français" },
  { code: "de-DE", name: "Deutsch" },
  { code: "it-IT", name: "Italiano" },
  { code: "pt-BR", name: "Português (Brasil)" },
  { code: "ru-RU", name: "Русский" },
  { code: "ar-SA", name: "العربية" },
] as const;

export type SupportedLanguageCode = (typeof SUPPORTED_LANGUAGES)[number]["code"];

export interface CustomCommand {
  id: string;
  command: string;
  description: string;
  prompt: string;
  enabled: boolean;
  createdAt: number;
  mode?: Mode;
  readonly?: boolean;
}

export interface DomainPrompt {
  id: string;
  domain: string;
  prompt: string;
  enabled: boolean;
  createdAt: number;
}

export interface GeneralSettingsConfig {
  maxSteps: number;
  maxActionsPerStep: number;
  maxFailures: number;
  useVision: boolean;
  useVisionForPlanner: boolean;
  planningInterval: number;
  showMcpIconInSidepanel: boolean;
  displayHighlights: boolean;
  minWaitPageLoad: number;
  homePageUrl: string;
  replayHistoricalTasks: boolean;
  uiLanguage: SupportedUILanguageCode;
  enableAutoSummary: boolean;
  customSummaryPrompt: string;
  defaultOutputLanguage: SupportedLanguageCode;
  enableBuiltInAI: boolean;
  customCommands: CustomCommand[];
  domainPrompts: DomainPrompt[];
}

// =============================================================================
// Analytics Settings Types
// =============================================================================

export interface AnalyticsSettingsConfig {
  enabled: boolean;
  anonymousUserId: string;
}

export type AnalyticsSettingsStorage = BaseStorage<AnalyticsSettingsConfig> & {
  updateSettings: (settings: Partial<AnalyticsSettingsConfig>) => Promise<void>;
  getSettings: () => Promise<AnalyticsSettingsConfig>;
  resetToDefaults: () => Promise<void>;
  generateAnonymousUserId: () => string;
};

// =============================================================================
// Firewall Settings Types
// =============================================================================

export interface FirewallConfig {
  allowList: string[];
  denyList: string[];
  enabled: boolean;
}

export type FirewallStorage = BaseStorage<FirewallConfig> & {
  updateFirewall: (settings: Partial<FirewallConfig>) => Promise<void>;
  getFirewall: () => Promise<FirewallConfig>;
  resetToDefaults: () => Promise<void>;
  addToAllowList: (url: string) => Promise<void>;
  removeFromAllowList: (url: string) => Promise<void>;
  addToDenyList: (url: string) => Promise<void>;
  removeFromDenyList: (url: string) => Promise<void>;
};

// =============================================================================
// Notion Settings Types
// =============================================================================

export interface NotionSettingsConfig {
  enabled: boolean;
  integrationToken: string;
  parentPageId: string;
  databaseId: string;
  lastValidated: number | null;
}

export type NotionSettingsStorage = BaseStorage<NotionSettingsConfig> & {
  updateSettings: (settings: Partial<NotionSettingsConfig>) => Promise<void>;
  getSettings: () => Promise<NotionSettingsConfig>;
  resetToDefaults: () => Promise<void>;
  isConfigured: () => Promise<boolean>;
};

export interface LogseqSettingsConfig {
  enabled: boolean;
  apiUrl: string;
  authToken: string;
  lastValidated: number | null;
}

export type LogseqSettingsStorage = BaseStorage<LogseqSettingsConfig> & {
  updateSettings: (settings: Partial<LogseqSettingsConfig>) => Promise<void>;
  getSettings: () => Promise<LogseqSettingsConfig>;
  resetToDefaults: () => Promise<void>;
  isConfigured: () => Promise<boolean>;
};

// =============================================================================
// Favorites Types
// =============================================================================

export interface FavoritePrompt {
  id: number;
  title: string;
  content: string;
  mode: "agent" | "ask" | "scraper";
  action?: "generate_summary";
}

export interface FavoritesStorage {
  nextId: number;
  prompts: FavoritePrompt[];
}

export interface FavoritePromptsStorage {
  addPrompt: (title: string, content: string, mode?: "agent" | "ask") => Promise<FavoritePrompt>;
  updatePrompt: (
    id: number,
    title: string,
    content: string,
    mode?: "agent" | "ask",
  ) => Promise<FavoritePrompt | undefined>;
  updatePromptTitle: (id: number, title: string) => Promise<FavoritePrompt | undefined>;
  removePrompt: (id: number) => Promise<void>;
  getAllPrompts: () => Promise<FavoritePrompt[]>;
  getPromptById: (id: number) => Promise<FavoritePrompt | undefined>;
  reorderPrompts: (draggedId: number, targetId: number) => Promise<void>;
}

// =============================================================================
// Unified App Settings
// =============================================================================

export interface UnifiedAppSettings {
  general: GeneralSettingsConfig;
  analytics: AnalyticsSettingsConfig;
  firewall: FirewallConfig;
  notion: NotionSettingsConfig;
  logseq: LogseqSettingsConfig;
  favorites: FavoritesStorage;
}

// =============================================================================
// Default Values
// =============================================================================

function getDefaultSummaryPrompt(): string {
  return `You are a helpful assistant that summarizes web pages. 
Provide a clear, concise summary of the main content, key points, and any important details.
Format your response in a readable way with bullet points for key information.`;
}

export const DEFAULT_GENERAL_SETTINGS: GeneralSettingsConfig = {
  maxSteps: 100,
  maxActionsPerStep: 5,
  maxFailures: 3,
  useVision: false,
  useVisionForPlanner: false,
  planningInterval: 3,
  showMcpIconInSidepanel: false,
  displayHighlights: true,
  minWaitPageLoad: 250,
  homePageUrl: "https://www.google.com",
  replayHistoricalTasks: false,
  uiLanguage: "en",
  enableAutoSummary: false,
  customSummaryPrompt: "",
  defaultOutputLanguage: "en-US",
  enableBuiltInAI: false,
  customCommands: [
    {
      id: "insight",
      command: "@insight",
      description: "Get insight from internet",
      prompt: getDefaultSummaryPrompt(),
      enabled: true,
      createdAt: Date.now(),
      mode: "ask" as Mode,
      readonly: true,
    },
    {
      id: "summarize",
      command: "@summarize",
      description: "Summarize the context",
      prompt: getDefaultSummaryPrompt(),
      enabled: true,
      createdAt: Date.now(),
      mode: "ask" as Mode,
      readonly: true,
    },
  ],
  domainPrompts: [],
};

export const DEFAULT_ANALYTICS_SETTINGS: AnalyticsSettingsConfig = {
  enabled: true,
  anonymousUserId: "",
};

export const DEFAULT_FIREWALL_SETTINGS: FirewallConfig = {
  allowList: [],
  denyList: [],
  enabled: true,
};

export const DEFAULT_NOTION_SETTINGS: NotionSettingsConfig = {
  enabled: false,
  integrationToken: "",
  parentPageId: "",
  databaseId: "",
  lastValidated: null,
};

export const DEFAULT_LOGSEQ_SETTINGS: LogseqSettingsConfig = {
  enabled: false,
  apiUrl: "http://127.0.0.1:12315",
  authToken: "",
  lastValidated: null,
};

const DEFAULT_FAVORITES: FavoritesStorage = {
  nextId: 1,
  prompts: [],
};

const DEFAULT_APP_SETTINGS: UnifiedAppSettings = {
  general: DEFAULT_GENERAL_SETTINGS,
  analytics: DEFAULT_ANALYTICS_SETTINGS,
  firewall: DEFAULT_FIREWALL_SETTINGS,
  notion: DEFAULT_NOTION_SETTINGS,
  logseq: DEFAULT_LOGSEQ_SETTINGS,
  favorites: DEFAULT_FAVORITES,
};

// =============================================================================
// Unified Storage
// =============================================================================

const unifiedStorage = createStorage<UnifiedAppSettings>("app-settings", DEFAULT_APP_SETTINGS, {
  storageEnum: StorageEnum.Local,
  liveUpdate: true,
});

export const appSettingsStore = unifiedStorage;

// =============================================================================
// Helper Functions
// =============================================================================

function generateAnonymousUserId(): string {
  return (
    "anon_" +
    Math.random().toString(36).substring(2, 15) +
    Math.random().toString(36).substring(2, 15)
  );
}

function normalizeUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "");
}

function normalizeDomain(domain: string): string {
  return domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0];
}

function extractDomain(url: string): string | null {
  try {
    let urlToParse = url;
    if (!url.match(/^https?:\/\//i)) {
      urlToParse = `https://${url}`;
    }
    const urlObj = new URL(urlToParse);
    let domain = urlObj.hostname.toLowerCase();
    if (domain.startsWith("www.")) {
      domain = domain.substring(4);
    }
    if (domain.includes(":")) {
      domain = domain.split(":")[0];
    }
    return domain;
  } catch {
    return null;
  }
}

// Default favorite prompts template
const defaultFavoritePrompts = [
  {
    title: "📄 Generate Summary",
    content: "",
    mode: "ask" as const,
    action: "generate_summary" as const,
  },
  {
    title: "📚 Explore AI Papers",
    content:
      "- Go to https://huggingface.co/papers and click through each of the first 3 papers.\n- For each paper:\n  - Record the title, URL and upvotes\n  - Summarise the abstract section\n- Finally, compile together a summary of all 3 papers, ranked by upvotes",
    mode: "agent" as const,
  },
];

// =============================================================================
// General Settings Store (Facade)
// =============================================================================

export const generalSettingsStore = {
  get: async () => (await unifiedStorage.get()).general,
  set: async (value: GeneralSettingsConfig) => {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({ ...current, general: value });
  },
  getSnapshot: () => unifiedStorage.getSnapshot()?.general ?? null,
  subscribe: (listener: () => void) => unifiedStorage.subscribe(listener),

  async updateSettings(settings: Partial<GeneralSettingsConfig>) {
    const current = await unifiedStorage.get();
    const currentSettings = current.general || DEFAULT_GENERAL_SETTINGS;
    const updatedSettings = {
      ...currentSettings,
      ...settings,
      // Force off to ignore legacy local storage values.
      // Previous behavior preserved for reference:
      // ...settings
      useVision: false,
      useVisionForPlanner: false,
    };

    // Previous behavior:
    // if (updatedSettings.useVision && !updatedSettings.displayHighlights) {
    //   updatedSettings.displayHighlights = true;
    // }

    await unifiedStorage.set({ ...current, general: updatedSettings });
  },

  async getSettings() {
    const current = await unifiedStorage.get();
    const settings = current.general;
    return {
      ...DEFAULT_GENERAL_SETTINGS,
      ...settings,
      // Force off to ignore legacy local storage values.
      // Previous behavior:
      // ...settings
      useVision: false,
      useVisionForPlanner: false,
      domainPrompts: settings?.domainPrompts ?? DEFAULT_GENERAL_SETTINGS.domainPrompts,
    };
  },

  async resetToDefaults() {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({ ...current, general: DEFAULT_GENERAL_SETTINGS });
  },

  async addDomainPrompt(domain: string, prompt: string) {
    const normalizedDomain = normalizeDomain(domain);
    const currentSettings = await this.getSettings();

    const existingIndex = currentSettings.domainPrompts.findIndex(
      (dp) => dp.domain === normalizedDomain,
    );

    if (existingIndex >= 0) {
      currentSettings.domainPrompts[existingIndex] = {
        ...currentSettings.domainPrompts[existingIndex],
        prompt,
        enabled: true,
      };
    } else {
      currentSettings.domainPrompts.push({
        id: crypto.randomUUID(),
        domain: normalizedDomain,
        prompt,
        enabled: true,
        createdAt: Date.now(),
      });
    }

    await this.updateSettings({ domainPrompts: currentSettings.domainPrompts });
  },

  async removeDomainPrompt(id: string) {
    const currentSettings = await this.getSettings();
    await this.updateSettings({
      domainPrompts: currentSettings.domainPrompts.filter((dp) => dp.id !== id),
    });
  },

  async toggleDomainPrompt(id: string) {
    const currentSettings = await this.getSettings();
    const updated = currentSettings.domainPrompts.map((dp) =>
      dp.id === id ? { ...dp, enabled: !dp.enabled } : dp,
    );
    await this.updateSettings({ domainPrompts: updated });
  },

  async getDomainPrompt(url: string): Promise<string | null> {
    const currentSettings = await this.getSettings();
    const domain = extractDomain(url);

    if (!domain) {
      return null;
    }

    const match = currentSettings.domainPrompts.find((dp) => {
      if (!dp.enabled) {
        return false;
      }
      const exactMatch = domain === dp.domain;
      const subdomainMatch = domain.endsWith(`.${dp.domain}`);
      return exactMatch || subdomainMatch;
    });

    return match ? match.prompt : null;
  },
};

// =============================================================================
// Analytics Settings Store (Facade)
// =============================================================================

export const analyticsSettingsStore: AnalyticsSettingsStorage = {
  get: async () => (await unifiedStorage.get()).analytics,
  set: async (valueOrUpdate) => {
    const current = await unifiedStorage.get();
    const newValue =
      typeof valueOrUpdate === "function" ? await valueOrUpdate(current.analytics) : valueOrUpdate;
    await unifiedStorage.set({ ...current, analytics: newValue });
  },
  getSnapshot: () => unifiedStorage.getSnapshot()?.analytics ?? null,
  subscribe: (listener: () => void) => unifiedStorage.subscribe(listener),

  async updateSettings(settings: Partial<AnalyticsSettingsConfig>) {
    const current = await unifiedStorage.get();
    const currentSettings = current.analytics || DEFAULT_ANALYTICS_SETTINGS;
    const updatedSettings = {
      ...currentSettings,
      ...settings,
    };
    await unifiedStorage.set({ ...current, analytics: updatedSettings });
  },

  async getSettings() {
    const current = await unifiedStorage.get();
    const settings = current.analytics;

    if (!settings?.anonymousUserId) {
      const newSettings = {
        ...DEFAULT_ANALYTICS_SETTINGS,
        ...settings,
        anonymousUserId: generateAnonymousUserId(),
      };
      const currentFull = await unifiedStorage.get();
      await unifiedStorage.set({ ...currentFull, analytics: newSettings });
      return newSettings;
    }

    return {
      ...DEFAULT_ANALYTICS_SETTINGS,
      ...settings,
    };
  },

  async resetToDefaults() {
    const current = await unifiedStorage.get();
    const currentSettings = current.analytics;
    const resetSettings = {
      ...DEFAULT_ANALYTICS_SETTINGS,
      anonymousUserId: currentSettings?.anonymousUserId || generateAnonymousUserId(),
    };
    await unifiedStorage.set({ ...current, analytics: resetSettings });
  },

  generateAnonymousUserId,
};

// =============================================================================
// Firewall Store (Facade)
// =============================================================================

export const firewallStore: FirewallStorage = {
  get: async () => (await unifiedStorage.get()).firewall,
  set: async (valueOrUpdate) => {
    const current = await unifiedStorage.get();
    const newValue =
      typeof valueOrUpdate === "function" ? await valueOrUpdate(current.firewall) : valueOrUpdate;
    await unifiedStorage.set({ ...current, firewall: newValue });
  },
  getSnapshot: () => unifiedStorage.getSnapshot()?.firewall ?? null,
  subscribe: (listener: () => void) => unifiedStorage.subscribe(listener),

  async updateFirewall(settings: Partial<FirewallConfig>) {
    const current = await unifiedStorage.get();
    const currentSettings = current.firewall || DEFAULT_FIREWALL_SETTINGS;
    await unifiedStorage.set({
      ...current,
      firewall: {
        ...currentSettings,
        ...settings,
      },
    });
  },

  async getFirewall() {
    const current = await unifiedStorage.get();
    return current.firewall || DEFAULT_FIREWALL_SETTINGS;
  },

  async resetToDefaults() {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({ ...current, firewall: DEFAULT_FIREWALL_SETTINGS });
  },

  async addToAllowList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();

    if (!currentSettings.allowList.includes(normalizedUrl)) {
      const denyList = currentSettings.denyList.filter((item) => item !== normalizedUrl);
      await this.updateFirewall({
        allowList: [...currentSettings.allowList, normalizedUrl],
        denyList,
      });
    }
  },

  async removeFromAllowList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();
    await this.updateFirewall({
      allowList: currentSettings.allowList.filter((item) => item !== normalizedUrl),
    });
  },

  async addToDenyList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();

    if (!currentSettings.denyList.includes(normalizedUrl)) {
      const allowList = currentSettings.allowList.filter((item) => item !== normalizedUrl);
      await this.updateFirewall({
        denyList: [...currentSettings.denyList, normalizedUrl],
        allowList,
      });
    }
  },

  async removeFromDenyList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();
    await this.updateFirewall({
      denyList: currentSettings.denyList.filter((item) => item !== normalizedUrl),
    });
  },
};

// =============================================================================
// Notion Settings Store (Facade)
// =============================================================================

export const notionSettingsStore: NotionSettingsStorage = {
  get: async () => (await unifiedStorage.get()).notion,
  set: async (valueOrUpdate) => {
    const current = await unifiedStorage.get();
    const newValue =
      typeof valueOrUpdate === "function" ? await valueOrUpdate(current.notion) : valueOrUpdate;
    await unifiedStorage.set({ ...current, notion: newValue });
  },
  getSnapshot: () => unifiedStorage.getSnapshot()?.notion ?? null,
  subscribe: (listener: () => void) => unifiedStorage.subscribe(listener),

  async updateSettings(settings: Partial<NotionSettingsConfig>) {
    const current = await unifiedStorage.get();
    const currentSettings = current.notion || DEFAULT_NOTION_SETTINGS;
    const updatedSettings = {
      ...currentSettings,
      ...settings,
    };
    await unifiedStorage.set({ ...current, notion: updatedSettings });
  },

  async getSettings() {
    const current = await unifiedStorage.get();
    const settings = current.notion;
    return {
      ...DEFAULT_NOTION_SETTINGS,
      ...settings,
    };
  },

  async resetToDefaults() {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({ ...current, notion: DEFAULT_NOTION_SETTINGS });
  },

  async isConfigured() {
    const settings = await this.getSettings();
    return settings.enabled && !!settings.integrationToken;
  },
};

export const logseqSettingsStore: LogseqSettingsStorage = {
  get: async () => (await unifiedStorage.get()).logseq,
  set: async (valueOrUpdate) => {
    const current = await unifiedStorage.get();
    const newValue =
      typeof valueOrUpdate === "function" ? await valueOrUpdate(current.logseq) : valueOrUpdate;
    await unifiedStorage.set({ ...current, logseq: newValue });
  },
  getSnapshot: () => unifiedStorage.getSnapshot()?.logseq ?? null,
  subscribe: (listener: () => void) => unifiedStorage.subscribe(listener),

  async updateSettings(settings: Partial<LogseqSettingsConfig>) {
    const current = await unifiedStorage.get();
    const currentSettings = current.logseq || DEFAULT_LOGSEQ_SETTINGS;
    const updatedSettings = {
      ...currentSettings,
      ...settings,
    };
    await unifiedStorage.set({ ...current, logseq: updatedSettings });
  },

  async getSettings() {
    const current = await unifiedStorage.get();
    const settings = current.logseq;
    return {
      ...DEFAULT_LOGSEQ_SETTINGS,
      ...settings,
    };
  },

  async resetToDefaults() {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({ ...current, logseq: DEFAULT_LOGSEQ_SETTINGS });
  },

  async isConfigured() {
    const settings = await this.getSettings();
    return settings.enabled && !!settings.apiUrl && !!settings.authToken;
  },
};

// =============================================================================
// Favorites Storage (Facade)
// =============================================================================

function createFavoritesStorage(): FavoritePromptsStorage {
  const getFavorites = async (): Promise<FavoritesStorage> => {
    const current = await unifiedStorage.get();
    return current.favorites || DEFAULT_FAVORITES;
  };

  const setFavorites = async (favorites: FavoritesStorage) => {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({ ...current, favorites });
  };

  return {
    addPrompt: async (
      title: string,
      content: string,
      mode: "agent" | "ask" = "agent",
    ): Promise<FavoritePrompt> => {
      const favorites = await getFavorites();
      const existingPrompt = favorites.prompts.find((prompt) => prompt.content === content);

      if (existingPrompt) {
        return existingPrompt;
      }

      const id = favorites.nextId;
      const newPrompt: FavoritePrompt = { id, title, content, mode };

      await setFavorites({
        nextId: id + 1,
        prompts: [newPrompt, ...favorites.prompts],
      });

      return newPrompt;
    },

    updatePrompt: async (
      id: number,
      title: string,
      content: string,
      mode: "agent" | "ask" = "agent",
    ): Promise<FavoritePrompt | undefined> => {
      const favorites = await getFavorites();
      let updatedPrompt: FavoritePrompt | undefined;

      const updatedPrompts = favorites.prompts.map((prompt) => {
        if (prompt.id === id) {
          updatedPrompt = { ...prompt, title, content, mode };
          return updatedPrompt;
        }
        return prompt;
      });

      if (!updatedPrompt) {
        return undefined;
      }

      await setFavorites({
        ...favorites,
        prompts: updatedPrompts,
      });

      return updatedPrompt;
    },

    updatePromptTitle: async (id: number, title: string): Promise<FavoritePrompt | undefined> => {
      const favorites = await getFavorites();
      let updatedPrompt: FavoritePrompt | undefined;

      const updatedPrompts = favorites.prompts.map((prompt) => {
        if (prompt.id === id) {
          updatedPrompt = { ...prompt, title };
          return updatedPrompt;
        }
        return prompt;
      });

      if (!updatedPrompt) {
        return undefined;
      }

      await setFavorites({
        ...favorites,
        prompts: updatedPrompts,
      });

      return updatedPrompt;
    },

    removePrompt: async (id: number): Promise<void> => {
      const favorites = await getFavorites();
      await setFavorites({
        ...favorites,
        prompts: favorites.prompts.filter((prompt) => prompt.id !== id),
      });
    },

    getAllPrompts: async (): Promise<FavoritePrompt[]> => {
      const favorites = await getFavorites();
      let prompts = favorites.prompts;

      // Check if storage is in initial state (empty prompts array and nextId=1)
      if (favorites.prompts.length === 0 && favorites.nextId === 1) {
        // Initialize with default prompts
        let currentFavorites = favorites;
        for (const prompt of defaultFavoritePrompts) {
          const id = currentFavorites.nextId;
          const newPrompt: FavoritePrompt = {
            id,
            title: prompt.title,
            content: prompt.content,
            mode: prompt.mode,
            action: (prompt as { action?: "generate_summary" }).action,
          };
          currentFavorites = {
            nextId: id + 1,
            prompts: [newPrompt, ...currentFavorites.prompts],
          };
        }
        await setFavorites(currentFavorites);
        prompts = currentFavorites.prompts;
      }

      return [...prompts].sort((a, b) => b.id - a.id);
    },

    getPromptById: async (id: number): Promise<FavoritePrompt | undefined> => {
      const favorites = await getFavorites();
      return favorites.prompts.find((prompt) => prompt.id === id);
    },

    reorderPrompts: async (draggedId: number, targetId: number): Promise<void> => {
      const favorites = await getFavorites();
      const promptsCopy = [...favorites.prompts];

      const sourceIndex = promptsCopy.findIndex((prompt) => prompt.id === draggedId);
      const targetIndex = promptsCopy.findIndex((prompt) => prompt.id === targetId);

      if (sourceIndex === -1 || targetIndex === -1) {
        return;
      }

      const [movedItem] = promptsCopy.splice(sourceIndex, 1);
      promptsCopy.splice(targetIndex, 0, movedItem);

      const numPrompts = promptsCopy.length;
      const updatedPromptsWithNewIds = promptsCopy.map((prompt, index) => ({
        ...prompt,
        id: numPrompts - index,
      }));

      await setFavorites({
        prompts: updatedPromptsWithNewIds,
        nextId: numPrompts + 1,
      });
    },
  };
}

const favoritesStorage = createFavoritesStorage();
export default favoritesStorage;
// Re-export for compatibility
