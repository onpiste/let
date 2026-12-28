import {
  PROVIDERS,
  type ProviderId,
  type PublicSettings
} from "@runlet/shared";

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
