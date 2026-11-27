import { createLogger } from "@onpiste/logger";
import { extensionAuthStore } from "../auth/extensionAuth";
import { createStorage } from "../base/base";
import { StorageEnum } from "../base/enums";
import { API_URL } from "../constants";
import { type AgentModelRecord, agentModelStore } from "../settings/agentModels";
import { isSystemProvider, type LLMKeyRecord, llmProviderStore } from "../settings/llmProviders";
import { type SpeechToTextRecord, speechToTextModelStore } from "../settings/speechToText";
import {
  appSettingsStore,
  type FavoritesStorage,
  type FirewallConfig,
  type GeneralSettingsConfig,
  type LogseqSettingsConfig,
  type NotionSettingsConfig,
  type UnifiedAppSettings,
} from "../unified/appSettings";

const CONFIG_SYNC_ENDPOINT = `${API_URL}/api/extension/config`;
const CONFIG_SYNC_DELAY_MS = 1500;
const CLOUD_CONFIG_VERSION = 1;
const logger = createLogger("ExtensionConfigSyncService");

type CloudGeneralSettings = Omit<GeneralSettingsConfig, "enableBuiltInAI">;
type CloudAnalyticsSettings = {
  enabled: boolean;
};

interface CloudAppSettings {
  general: CloudGeneralSettings;
  analytics: CloudAnalyticsSettings;
  firewall: FirewallConfig;
  notion: NotionSettingsConfig;
  logseq: LogseqSettingsConfig;
  favorites: FavoritesStorage;
}

interface CloudExtensionConfig {
  version: number;
  updatedAt: number;
  appSettings: CloudAppSettings;
  llmProviders: LLMKeyRecord;
  agentModels: AgentModelRecord;
  speechToText: SpeechToTextRecord;
}

interface ExtensionConfigResponse {
  success: boolean;
  config: unknown;
}

interface ExtensionConfigSyncMeta {
  lastPulledAt: number;
  lastPushedAt: number;
}

const DEFAULT_SYNC_META: ExtensionConfigSyncMeta = {
  lastPulledAt: 0,
  lastPushedAt: 0,
};

const syncMetaStore = createStorage<ExtensionConfigSyncMeta>(
  "extension-config-sync-meta",
  DEFAULT_SYNC_META,
  {
    storageEnum: StorageEnum.Local,
    liveUpdate: true,
  },
);

function summarizeConfig(config: CloudExtensionConfig): Record<string, unknown> {
  return {
    version: config.version,
    updatedAt: config.updatedAt,
    providerCount: Object.keys(config.llmProviders.providers ?? {}).length,
    agentModelCount: Object.keys(config.agentModels.agents ?? {}).length,
    speechToTextProvider: config.speechToText.speechToTextModel?.provider ?? null,
    generalKeys: Object.keys(config.appSettings.general ?? {}).length,
    favoritesCount: config.appSettings.favorites?.prompts?.length ?? 0,
    notionEnabled: config.appSettings.notion?.enabled ?? false,
    logseqEnabled: config.appSettings.logseq?.enabled ?? false,
    analyticsEnabled: config.appSettings.analytics?.enabled ?? false,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function stripDeviceSpecificFields(appSettings: UnifiedAppSettings): CloudAppSettings {
  const { enableBuiltInAI: _enableBuiltInAI, ...general } = appSettings.general;

  return {
    general,
    analytics: {
      enabled: appSettings.analytics.enabled,
    },
    firewall: appSettings.firewall,
    notion: appSettings.notion,
    logseq: appSettings.logseq,
    favorites: appSettings.favorites,
  };
}

function filterSyncedProviders(record: LLMKeyRecord): LLMKeyRecord {
  const providers = Object.fromEntries(
    Object.entries(record.providers ?? {}).filter(([providerId]) => !isSystemProvider(providerId)),
  );

  return { providers };
}

function serializeComparableConfig(config: CloudExtensionConfig): string {
  return JSON.stringify({
    ...config,
    updatedAt: 0,
  });
}

function parseCloudExtensionConfig(config: unknown): CloudExtensionConfig | null {
  if (!isObject(config)) {
    return null;
  }

  if (
    typeof config.version !== "number" ||
    typeof config.updatedAt !== "number" ||
    !isObject(config.appSettings) ||
    !isObject(config.llmProviders) ||
    !isObject(config.agentModels) ||
    !isObject(config.speechToText)
  ) {
    return null;
  }

  return config as unknown as CloudExtensionConfig;
}

export class ExtensionConfigSyncService {
  private pushTimerId: number | null = null;
  private subscriptions: Array<() => void> = [];
  private applyingRemoteConfig = false;
  private lastSyncedComparableConfig: string | null = null;
  private initialSyncPromise: Promise<void> | null = null;

  async initialize(): Promise<void> {
    const isAuthenticated = await extensionAuthStore.isTokenValid();
    if (!isAuthenticated) {
      logger.info("initialize skipped because user is not authenticated");
      this.stop();
      return;
    }

    logger.info("initialize start");
    this.startWatchingLocalChanges();

    if (!this.initialSyncPromise) {
      logger.info("creating initial sync promise");
      this.initialSyncPromise = this.performInitialSync().finally(() => {
        this.initialSyncPromise = null;
      });
    } else {
      logger.info("reusing in-flight initial sync promise");
    }

    await this.initialSyncPromise;
    logger.info("initialize completed");
  }

  stop(): void {
    if (this.pushTimerId) {
      clearTimeout(this.pushTimerId);
      this.pushTimerId = null;
    }

    for (const unsubscribe of this.subscriptions) {
      unsubscribe();
    }
    this.subscriptions = [];
    this.applyingRemoteConfig = false;
    this.initialSyncPromise = null;
    logger.info("stopped sync service");
  }

  async syncImmediately(): Promise<void> {
    await this.pushLocalConfig();
  }

  private startWatchingLocalChanges(): void {
    if (this.subscriptions.length > 0) {
      logger.info("local change watchers already active");
      return;
    }

    const schedule = () => {
      if (this.applyingRemoteConfig) {
        logger.info("ignored local change while applying remote config");
        return;
      }
      this.schedulePush();
    };

    this.subscriptions = [
      appSettingsStore.subscribe(schedule),
      llmProviderStore.subscribe(schedule),
      agentModelStore.subscribe(schedule),
      speechToTextModelStore.subscribe(schedule),
    ];

    logger.info("started watching local config changes", {
      watcherCount: this.subscriptions.length,
    });
  }

  private async performInitialSync(): Promise<void> {
    logger.info("performing initial sync");
    const remoteConfig = await this.fetchRemoteConfig();

    if (!remoteConfig) {
      logger.info("no remote config found during initial sync, pushing local config");
      await this.pushLocalConfig();
      return;
    }

    const localComparable = serializeComparableConfig(await this.buildLocalConfig());
    const remoteComparable = serializeComparableConfig(remoteConfig);

    this.lastSyncedComparableConfig = remoteComparable;

    if (localComparable !== remoteComparable) {
      logger.info("remote config differs from local config, applying remote version", {
        localSummary: summarizeConfig(await this.buildLocalConfig()),
        remoteSummary: summarizeConfig(remoteConfig),
      });
      await this.applyRemoteConfig(remoteConfig);
    } else {
      logger.info("remote config matches local config during initial sync");
    }

    await syncMetaStore.set((current) => ({
      ...current,
      lastPulledAt: Date.now(),
    }));
    logger.info("initial sync completed");
  }

  private schedulePush(): void {
    if (this.pushTimerId) {
      clearTimeout(this.pushTimerId);
      logger.info("resetting pending push timer");
    }

    logger.info("scheduling config push", {
      delayMs: CONFIG_SYNC_DELAY_MS,
    });
    this.pushTimerId = setTimeout(() => {
      this.pushTimerId = null;
      this.pushLocalConfig().catch((error) => {
        logger.error("Failed to push config:", error);
      });
    }, CONFIG_SYNC_DELAY_MS) as unknown as number;
  }

  private async buildLocalConfig(): Promise<CloudExtensionConfig> {
    const [appSettings, llmProviders, agentModels, speechToText] = await Promise.all([
      appSettingsStore.get(),
      llmProviderStore.get(),
      agentModelStore.get(),
      speechToTextModelStore.get(),
    ]);

    return {
      version: CLOUD_CONFIG_VERSION,
      updatedAt: Date.now(),
      appSettings: stripDeviceSpecificFields(appSettings),
      llmProviders: filterSyncedProviders(llmProviders),
      agentModels,
      speechToText,
    };
  }

  private async applyRemoteConfig(remoteConfig: CloudExtensionConfig): Promise<void> {
    this.applyingRemoteConfig = true;
    logger.info("applying remote config", {
      remoteSummary: summarizeConfig(remoteConfig),
    });

    try {
      const localAppSettings = await appSettingsStore.get();
      const nextAppSettings: UnifiedAppSettings = {
        ...localAppSettings,
        general: {
          ...localAppSettings.general,
          ...remoteConfig.appSettings.general,
        },
        analytics: {
          ...localAppSettings.analytics,
          enabled: remoteConfig.appSettings.analytics.enabled,
        },
        firewall: remoteConfig.appSettings.firewall,
        notion: remoteConfig.appSettings.notion,
        logseq: remoteConfig.appSettings.logseq,
        favorites: remoteConfig.appSettings.favorites,
      };

      await appSettingsStore.set(nextAppSettings);
      await llmProviderStore.set(filterSyncedProviders(remoteConfig.llmProviders));
      await agentModelStore.set(remoteConfig.agentModels);
      await speechToTextModelStore.set(remoteConfig.speechToText);

      this.lastSyncedComparableConfig = serializeComparableConfig(remoteConfig);

      await syncMetaStore.set((current) => ({
        ...current,
        lastPulledAt: Date.now(),
      }));
      logger.info("applied remote config successfully");
    } finally {
      this.applyingRemoteConfig = false;
      logger.info("finished remote config application");
    }
  }

  private async fetchRemoteConfig(): Promise<CloudExtensionConfig | null> {
    const token = await extensionAuthStore.getToken();
    if (!token) {
      logger.warn("fetchRemoteConfig skipped because no token is available");
      return null;
    }

    logger.info("fetching remote config");
    const response = await fetch(CONFIG_SYNC_ENDPOINT, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        logger.info("remote config not found", {
          status: response.status,
        });
        return null;
      }
      logger.warn("remote config fetch failed", {
        status: response.status,
      });
      throw new Error(`Config fetch failed with status ${response.status}`);
    }

    const result = (await response.json()) as ExtensionConfigResponse;
    if (!result.success || !result.config) {
      logger.warn("remote config response did not contain a usable config", {
        success: result.success,
        hasConfig: !!result.config,
      });
      return null;
    }

    const parsedConfig = parseCloudExtensionConfig(result.config);
    if (!parsedConfig) {
      logger.warn("remote config payload failed validation");
      return null;
    }

    logger.info("fetched remote config successfully", {
      remoteSummary: summarizeConfig(parsedConfig),
    });
    return parsedConfig;
  }

  private async pushLocalConfig(): Promise<void> {
    const token = await extensionAuthStore.getToken();
    if (!token) {
      logger.warn("pushLocalConfig skipped because no token is available");
      return;
    }

    const localConfig = await this.buildLocalConfig();
    const comparable = serializeComparableConfig(localConfig);
    if (comparable === this.lastSyncedComparableConfig) {
      logger.info("pushLocalConfig skipped because config is unchanged", {
        localSummary: summarizeConfig(localConfig),
      });
      return;
    }

    logger.info("pushing local config to remote", {
      localSummary: summarizeConfig(localConfig),
    });
    const response = await fetch(CONFIG_SYNC_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        config: localConfig,
      }),
    });

    if (!response.ok) {
      logger.warn("config push failed", {
        status: response.status,
      });
      throw new Error(`Config push failed with status ${response.status}`);
    }

    this.lastSyncedComparableConfig = comparable;

    await syncMetaStore.set((current) => ({
      ...current,
      lastPushedAt: Date.now(),
    }));
    logger.info("pushed local config successfully");
  }
}

export const extensionConfigSyncService = new ExtensionConfigSyncService();
