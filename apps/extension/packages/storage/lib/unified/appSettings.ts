import type { Mode } from "@cot/extension-shared/lib/types/mode";

import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import type { BaseStorage } from "../base/types";
import { AUTO_SUMMARY_PROMPT } from "../constants";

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
  { code: "ar", name: "العربية" }
] as const;

export type SupportedUILanguageCode =
  (typeof SUPPORTED_UI_LANGUAGES)[number]["code"];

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
  { code: "ar-SA", name: "العربية" }
] as const;

export type SupportedLanguageCode =
  (typeof SUPPORTED_LANGUAGES)[number]["code"];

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
  /** The reply language for page questions; "auto" follows the question. */
  defaultOutputLanguage: SupportedLanguageCode | "auto";
  enableBuiltInAI: boolean;
  customCommands: CustomCommand[];
  domainPrompts: DomainPrompt[];
}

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
  addPrompt: (
    title: string,
    content: string,
    mode?: "agent" | "ask"
  ) => Promise<FavoritePrompt>;
  updatePrompt: (
    id: number,
    title: string,
    content: string,
    mode?: "agent" | "ask"
  ) => Promise<FavoritePrompt | undefined>;
  updatePromptTitle: (
    id: number,
    title: string
  ) => Promise<FavoritePrompt | undefined>;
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
  firewall: FirewallConfig;
  favorites: FavoritesStorage;
}

// =============================================================================
// Default Values
// =============================================================================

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
  defaultOutputLanguage: "auto",
  enableBuiltInAI: false,
  customCommands: [
    {
      id: "insight",
      command: "@insight",
      description: "Key insights and open questions in this page",
      prompt:
        "What are the key insights, implications and open questions in this page? {{userInput}}",
      enabled: true,
      createdAt: Date.now(),
      mode: "ask",
      readonly: true
    },
    {
      id: "summarize",
      command: "@summarize",
      description: "Summarize this page",
      prompt: `${AUTO_SUMMARY_PROMPT} {{userInput}}`,
      enabled: true,
      createdAt: Date.now(),
      mode: "ask",
      readonly: true
    }
  ],
  domainPrompts: []
};

export const DEFAULT_FIREWALL_SETTINGS: FirewallConfig = {
  allowList: [],
  denyList: [],
  enabled: true
};

const DEFAULT_FAVORITES: FavoritesStorage = {
  nextId: 1,
  prompts: []
};

const DEFAULT_APP_SETTINGS: UnifiedAppSettings = {
  general: DEFAULT_GENERAL_SETTINGS,
  firewall: DEFAULT_FIREWALL_SETTINGS,
  favorites: DEFAULT_FAVORITES
};

// =============================================================================
// Unified Storage
// =============================================================================

const unifiedStorage = createStorage<UnifiedAppSettings>(
  "app-settings",
  DEFAULT_APP_SETTINGS,
  {
    storageEnum: StorageEnum.Local,
    liveUpdate: true
  }
);

export const appSettingsStore = unifiedStorage;

// =============================================================================
// Helper Functions
// =============================================================================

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
    action: "generate_summary" as const
  },
  {
    title: "📚 Explore AI Papers",
    content:
      "- Go to https://huggingface.co/papers and click through each of the first 3 papers.\n- For each paper:\n  - Record the title, URL and upvotes\n  - Summarise the abstract section\n- Finally, compile together a summary of all 3 papers, ranked by upvotes",
    mode: "agent" as const
  }
];

/**
 * The built-in (readonly) snippets always carry today's prompt, so an
 * install that saved onpiste's old ones gets the new ones; the user's own
 * snippets and the enabled switch are kept.
 */
function withCurrentBuiltIns(commands: CustomCommand[]) {
  return commands.map((c) => {
    const builtIn = DEFAULT_GENERAL_SETTINGS.customCommands.find(
      (d) => d.readonly && d.id === c.id
    );
    return builtIn ? { ...builtIn, enabled: c.enabled } : c;
  });
}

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
      useVisionForPlanner: false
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
      domainPrompts:
        settings?.domainPrompts ?? DEFAULT_GENERAL_SETTINGS.domainPrompts,
      customCommands: withCurrentBuiltIns(
        settings?.customCommands ?? DEFAULT_GENERAL_SETTINGS.customCommands
      )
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
      (dp) => dp.domain === normalizedDomain
    );

    if (existingIndex >= 0) {
      currentSettings.domainPrompts[existingIndex] = {
        ...currentSettings.domainPrompts[existingIndex],
        prompt,
        enabled: true
      };
    } else {
      currentSettings.domainPrompts.push({
        id: crypto.randomUUID(),
        domain: normalizedDomain,
        prompt,
        enabled: true,
        createdAt: Date.now()
      });
    }

    await this.updateSettings({ domainPrompts: currentSettings.domainPrompts });
  },

  async removeDomainPrompt(id: string) {
    const currentSettings = await this.getSettings();
    await this.updateSettings({
      domainPrompts: currentSettings.domainPrompts.filter((dp) => dp.id !== id)
    });
  },

  async toggleDomainPrompt(id: string) {
    const currentSettings = await this.getSettings();
    const updated = currentSettings.domainPrompts.map((dp) =>
      dp.id === id ? { ...dp, enabled: !dp.enabled } : dp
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
  }
};

// =============================================================================
// Firewall Store (Facade)
// =============================================================================

export const firewallStore: FirewallStorage = {
  get: async () => (await unifiedStorage.get()).firewall,
  set: async (valueOrUpdate) => {
    const current = await unifiedStorage.get();
    const newValue =
      typeof valueOrUpdate === "function"
        ? await valueOrUpdate(current.firewall)
        : valueOrUpdate;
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
        ...settings
      }
    });
  },

  async getFirewall() {
    const current = await unifiedStorage.get();
    return current.firewall || DEFAULT_FIREWALL_SETTINGS;
  },

  async resetToDefaults() {
    const current = await unifiedStorage.get();
    await unifiedStorage.set({
      ...current,
      firewall: DEFAULT_FIREWALL_SETTINGS
    });
  },

  async addToAllowList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();

    if (!currentSettings.allowList.includes(normalizedUrl)) {
      const denyList = currentSettings.denyList.filter(
        (item) => item !== normalizedUrl
      );
      await this.updateFirewall({
        allowList: [...currentSettings.allowList, normalizedUrl],
        denyList
      });
    }
  },

  async removeFromAllowList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();
    await this.updateFirewall({
      allowList: currentSettings.allowList.filter(
        (item) => item !== normalizedUrl
      )
    });
  },

  async addToDenyList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();

    if (!currentSettings.denyList.includes(normalizedUrl)) {
      const allowList = currentSettings.allowList.filter(
        (item) => item !== normalizedUrl
      );
      await this.updateFirewall({
        denyList: [...currentSettings.denyList, normalizedUrl],
        allowList
      });
    }
  },

  async removeFromDenyList(url: string) {
    const normalizedUrl = normalizeUrl(url);
    const currentSettings = await this.getFirewall();
    await this.updateFirewall({
      denyList: currentSettings.denyList.filter(
        (item) => item !== normalizedUrl
      )
    });
  }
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
      mode: "agent" | "ask" = "agent"
    ): Promise<FavoritePrompt> => {
      const favorites = await getFavorites();
      const existingPrompt = favorites.prompts.find(
        (prompt) => prompt.content === content
      );

      if (existingPrompt) {
        return existingPrompt;
      }

      const id = favorites.nextId;
      const newPrompt: FavoritePrompt = { id, title, content, mode };

      await setFavorites({
        nextId: id + 1,
        prompts: [newPrompt, ...favorites.prompts]
      });

      return newPrompt;
    },

    updatePrompt: async (
      id: number,
      title: string,
      content: string,
      mode: "agent" | "ask" = "agent"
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
        prompts: updatedPrompts
      });

      return updatedPrompt;
    },

    updatePromptTitle: async (
      id: number,
      title: string
    ): Promise<FavoritePrompt | undefined> => {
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
        prompts: updatedPrompts
      });

      return updatedPrompt;
    },

    removePrompt: async (id: number): Promise<void> => {
      const favorites = await getFavorites();
      await setFavorites({
        ...favorites,
        prompts: favorites.prompts.filter((prompt) => prompt.id !== id)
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
            action: (prompt as { action?: "generate_summary" }).action
          };
          currentFavorites = {
            nextId: id + 1,
            prompts: [newPrompt, ...currentFavorites.prompts]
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

    reorderPrompts: async (
      draggedId: number,
      targetId: number
    ): Promise<void> => {
      const favorites = await getFavorites();
      const promptsCopy = [...favorites.prompts];

      const sourceIndex = promptsCopy.findIndex(
        (prompt) => prompt.id === draggedId
      );
      const targetIndex = promptsCopy.findIndex(
        (prompt) => prompt.id === targetId
      );

      if (sourceIndex === -1 || targetIndex === -1) {
        return;
      }

      const [movedItem] = promptsCopy.splice(sourceIndex, 1);
      promptsCopy.splice(targetIndex, 0, movedItem);

      const numPrompts = promptsCopy.length;
      const updatedPromptsWithNewIds = promptsCopy.map((prompt, index) => ({
        ...prompt,
        id: numPrompts - index
      }));

      await setFavorites({
        prompts: updatedPromptsWithNewIds,
        nextId: numPrompts + 1
      });
    }
  };
}

const favoritesStorage = createFavoritesStorage();
export default favoritesStorage;
// Re-export for compatibility
