import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import type { BaseStorage } from "../base/types";
import { AUTO_SUMMARY_PROMPT } from "../constants";

// =============================================================================
// General Settings Types
// =============================================================================

export interface CustomCommand {
  id: string;
  command: string;
  description: string;
  prompt: string;
  enabled: boolean;
  createdAt: number;
  readonly?: boolean;
}

export interface DomainPrompt {
  id: string;
  domain: string;
  prompt: string;
  enabled: boolean;
  createdAt: number;
}

/**
 * The options page's settings. Saved settings from onpiste may still hold
 * fields it had (agent limits, languages); nothing reads them.
 */
export interface GeneralSettingsConfig {
  displayHighlights: boolean;
  homePageUrl: string;
  enableAutoSummary: boolean;
  customSummaryPrompt: string;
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

type FirewallStorage = BaseStorage<FirewallConfig> & {
  updateFirewall: (settings: Partial<FirewallConfig>) => Promise<void>;
  getFirewall: () => Promise<FirewallConfig>;
  addToAllowList: (url: string) => Promise<void>;
  removeFromAllowList: (url: string) => Promise<void>;
  addToDenyList: (url: string) => Promise<void>;
  removeFromDenyList: (url: string) => Promise<void>;
};

// =============================================================================
// Unified App Settings
// =============================================================================

interface UnifiedAppSettings {
  general: GeneralSettingsConfig;
  firewall: FirewallConfig;
}

// =============================================================================
// Default Values
// =============================================================================

export const DEFAULT_GENERAL_SETTINGS: GeneralSettingsConfig = {
  displayHighlights: true,
  homePageUrl: "https://www.google.com",
  enableAutoSummary: false,
  customSummaryPrompt: "",
  customCommands: [
    {
      id: "insight",
      command: "@insight",
      description: "Key insights and open questions in this page",
      prompt:
        "What are the key insights, implications and open questions in this page? {{userInput}}",
      enabled: true,
      createdAt: Date.now(),
      readonly: true
    },
    {
      id: "summarize",
      command: "@summarize",
      description: "Summarize this page",
      prompt: `${AUTO_SUMMARY_PROMPT} {{userInput}}`,
      enabled: true,
      createdAt: Date.now(),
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

const DEFAULT_APP_SETTINGS: UnifiedAppSettings = {
  general: DEFAULT_GENERAL_SETTINGS,
  firewall: DEFAULT_FIREWALL_SETTINGS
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
    await unifiedStorage.set({
      ...current,
      general: { ...currentSettings, ...settings }
    });
  },

  async getSettings() {
    const current = await unifiedStorage.get();
    const settings = current.general;
    return {
      ...DEFAULT_GENERAL_SETTINGS,
      ...settings,
      domainPrompts:
        settings?.domainPrompts ?? DEFAULT_GENERAL_SETTINGS.domainPrompts,
      customCommands: withCurrentBuiltIns(
        settings?.customCommands ?? DEFAULT_GENERAL_SETTINGS.customCommands
      )
    };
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
