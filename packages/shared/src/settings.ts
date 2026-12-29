/**
 * Per-user settings, stored in the user's Think assistant and edited from the
 * settings page. Every client imports this module, so it must stay pure: no
 * runtime-specific APIs and no server-only dependencies.
 */

import { APPROVAL_MODES, type ApprovalMode } from "./approval";
import {
  AVATAR_MAX,
  isReplyStyle,
  normalizePersona,
  PERSONA_MAX,
  type ReplyStyle
} from "./persona";

export type ProviderId =
  | "workers-ai"
  | "openai"
  | "anthropic"
  | "google"
  | "deepseek";
export type KeyedProvider = Exclude<ProviderId, "workers-ai">;

export const PROVIDERS: Record<
  ProviderId,
  { label: string; defaultModel: string; suggestions: string[] }
> = {
  "workers-ai": {
    label: "Workers AI",
    defaultModel: "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
    // Open models from the Workers AI catalog that handle tool calls well;
    // the field stays free text for anything newer.
    suggestions: [
      "@cf/moonshotai/kimi-k2.7-code",
      "@cf/moonshotai/kimi-k2.6",
      "@cf/openai/gpt-oss-120b",
      "@cf/openai/gpt-oss-20b",
      "@cf/zai-org/glm-4.7-flash",
      "@cf/meta/llama-4-scout-17b-16e-instruct",
      "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
      "@cf/mistralai/mistral-small-3.1-24b-instruct",
      "@cf/google/gemma-4-26b-a4b-it",
      "@cf/qwen/qwen3-30b-a3b-fp8",
      "@cf/nvidia/nemotron-3-120b-a12b",
      "@cf/deepseek-ai/deepseek-v4.1-flash-1017",
      "@cf/deepseek-ai/deepseek-r1-distill-qwen-32b"
    ]
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-5.5",
    suggestions: ["gpt-5.5"]
  },
  anthropic: {
    label: "Anthropic",
    defaultModel: "claude-sonnet-5-5",
    suggestions: ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]
  },
  google: {
    label: "Google",
    defaultModel: "",
    suggestions: []
  },
  deepseek: {
    label: "DeepSeek",
    defaultModel: "deepseek-v4-flash",
    suggestions: ["deepseek-v4-flash", "deepseek-v4-pro"]
  }
};

export type Settings = {
  assistantName: string;
  /** An emoji or a few letters shown for the assistant; "" shows the spark. */
  assistantAvatar: string;
  /** The tone replies take (`REPLY_STYLES`). */
  replyStyle: ReplyStyle;
  /**
   * Replaces the opening of the system prompt (`DEFAULT_PERSONA`); "" keeps
   * the default. Tool guidance after it stays fixed.
   */
  persona: string;
  /** Extra instructions appended to the persona. */
  instructions: string;
  /** "auto" mirrors the user's language; otherwise a language name. */
  language: string;
  provider: ProviderId;
  model: string;
  /** Whether sandbox commands and file writes wait for the user's approval. */
  approvalMode: ApprovalMode;
  apiKeys: Partial<Record<KeyedProvider, string>>;
};

/** What the settings page sees: API keys are never sent back in full. */
export type PublicSettings = Omit<Settings, "apiKeys"> & {
  apiKeys: Partial<Record<KeyedProvider, { last4: string }>>;
};

/**
 * A settings change from the page. For an API key, a string sets it, null
 * removes it and a missing entry leaves it unchanged.
 */
export type SettingsPatch = Partial<Omit<Settings, "apiKeys">> & {
  apiKeys?: Partial<Record<KeyedProvider, string | null>>;
};

export const DEFAULT_SETTINGS: Settings = {
  assistantName: "Cot",
  assistantAvatar: "",
  replyStyle: "balanced",
  persona: "",
  instructions: "",
  language: "auto",
  provider: "workers-ai",
  model: PROVIDERS["workers-ai"].defaultModel,
  approvalMode: "auto",
  apiKeys: {}
};

export function toPublicSettings(settings: Settings): PublicSettings {
  const apiKeys: PublicSettings["apiKeys"] = {};
  for (const [provider, key] of Object.entries(settings.apiKeys)) {
    if (key) apiKeys[provider as KeyedProvider] = { last4: key.slice(-4) };
  }
  return { ...settings, apiKeys };
}

/**
 * What was edited in a settings form since it loaded. Sending only this
 * keeps a page left open from putting back old values over a choice made
 * meanwhile elsewhere. API keys go separately: a form never holds them in
 * full. Provider and model go together, as one means nothing without the
 * other. Mirrored by `save()` in AssistantSection.swift.
 */
export function settingsChanges(
  loaded: PublicSettings,
  edited: PublicSettings
): SettingsPatch {
  const { apiKeys: _keys, ...fields } = edited;
  const patch: SettingsPatch = Object.fromEntries(
    Object.entries(fields).filter(
      ([key, value]) => loaded[key as keyof PublicSettings] !== value
    )
  );
  if (patch.provider !== undefined || patch.model !== undefined) {
    patch.provider = edited.provider;
    patch.model = edited.model;
  }
  return patch;
}

const LIMITS = {
  assistantName: 40,
  assistantAvatar: AVATAR_MAX,
  persona: PERSONA_MAX,
  instructions: 4000,
  language: 40
};

/** Applies a patch, rejecting values the assistant could not run with. */
export function applySettingsPatch(
  current: Settings,
  patch: SettingsPatch
): Settings {
  const next: Settings = {
    ...current,
    ...patch,
    apiKeys: { ...current.apiKeys }
  };
  for (const [provider, key] of Object.entries(patch.apiKeys ?? {})) {
    if (!(provider in PROVIDERS) || provider === "workers-ai") continue;
    if (key === null || key === "") {
      delete next.apiKeys[provider as KeyedProvider];
    } else if (typeof key === "string") {
      next.apiKeys[provider as KeyedProvider] = key.trim();
    }
  }

  next.assistantName =
    next.assistantName.trim() || DEFAULT_SETTINGS.assistantName;
  next.assistantAvatar = next.assistantAvatar.trim();
  next.persona = normalizePersona(next.persona);
  next.language = next.language.trim() || "auto";
  next.model = next.model.trim();
  for (const [field, max] of Object.entries(LIMITS)) {
    if (next[field as keyof typeof LIMITS].length > max) {
      throw new Error(`${field} is too long (max ${max} characters).`);
    }
  }
  if (!(next.provider in PROVIDERS)) {
    throw new Error(`Unknown provider: ${next.provider}`);
  }
  if (!isReplyStyle(next.replyStyle)) {
    throw new Error(`Unknown reply style: ${String(next.replyStyle)}`);
  }
  if (!(next.approvalMode in APPROVAL_MODES)) {
    throw new Error(`Unknown approval mode: ${next.approvalMode}`);
  }
  if (!next.model) throw new Error("Choose a model.");
  if (next.provider !== "workers-ai" && !next.apiKeys[next.provider]) {
    throw new Error(
      `Add an API key for ${PROVIDERS[next.provider].label} before selecting it.`
    );
  }
  return next;
}
