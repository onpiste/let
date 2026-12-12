import { useEffect, useState } from "react";

import {
  PROVIDERS,
  type ChatModel,
  type ProviderId,
  type PublicSettings
} from "@cot/shared";

import { chatApi, type AgentHandle } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";
import { errorText } from "../lib/errors";
import type { Notice } from "./notice-toast";

/** "@cf/openai/gpt-oss-120b" → "gpt-oss-120b". */
export const modelLabel = (model: string) => model.split("/").pop() ?? model;

/** One provider's models in a picker. */
export type ModelGroup = {
  provider: ProviderId;
  label: string;
  models: string[];
};

/** The models offered: each usable provider's suggestions and default. */
export function modelChoices(settings: PublicSettings): ModelGroup[] {
  const usable = (Object.keys(PROVIDERS) as ProviderId[]).filter(
    (p) => p === "workers-ai" || settings.apiKeys[p]
  );
  return usable.map((provider) => {
    const { label, defaultModel, suggestions } = PROVIDERS[provider];
    const models = new Set([defaultModel, ...suggestions].filter(Boolean));
    if (provider === settings.provider && settings.model) {
      models.add(settings.model);
    }
    return { provider, label, models: [...models] };
  });
}

const encode = (m: ChatModel) => `${m.provider}|${m.model}`;

/**
 * Which model this chat runs on: the one in Settings, or another the user
 * can run (Workers AI, or a provider they gave a key for), for this chat
 * only. Mirrors `ChatModelMenu.swift`.
 */
export function ChatModelPicker({
  agent,
  settings,
  onNotice
}: {
  /** The chat's own socket. */
  agent: AgentHandle;
  settings: PublicSettings | null;
  onNotice: (notice: Notice) => void;
}) {
  const [model, setModel] = useState<ChatModel | null>(null);

  useEffect(() => {
    let live = true;
    chatApi(agent)
      .getChatModel()
      .then((m) => live && setModel(m))
      .catch((e: unknown) =>
        devLog.warn("chat", "Reading the chat's model failed", {
          error: String(e)
        })
      );
    return () => {
      live = false;
    };
  }, [agent]);

  if (!settings) return null;

  const pick = (value: string) => {
    const at = value.indexOf("|");
    const next =
      at < 0
        ? null
        : {
            provider: value.slice(0, at) as ProviderId,
            model: value.slice(at + 1)
          };
    const before = model;
    setModel(next);
    chatApi(agent)
      .setChatModel(next)
      .catch((e: unknown) => {
        setModel(before);
        onNotice({
          icon: "⚠️",
          title: "Can't switch model",
          text: errorText(e)
        });
      });
  };

  const groups = modelChoices(settings);
  // A model picked earlier that is no longer offered still shows.
  const listed = groups.some(
    (g) => g.provider === model?.provider && g.models.includes(model.model)
  );

  return (
    <label className="model-pill" title="Model for this chat">
      <span className="sr-only">Model for this chat</span>
      <select
        value={model ? encode(model) : ""}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">{modelLabel(settings.model)} (default)</option>
        {model && !listed && (
          <option value={encode(model)}>{modelLabel(model.model)}</option>
        )}
        {groups.map((g) => (
          <optgroup key={g.provider} label={g.label}>
            {g.models.map((m) => (
              <option
                key={m}
                value={encode({ provider: g.provider, model: m })}
              >
                {modelLabel(m)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
