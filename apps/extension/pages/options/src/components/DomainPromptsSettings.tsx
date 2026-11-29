import { useEffect, useState } from "react";

import { t } from "@cot/extension-i18n";
import {
  type DomainPrompt,
  generalSettingsStore
} from "@cot/extension-storage";
import { Button } from "@cot/extension-ui/components/button";
import { Switch } from "@cot/extension-ui/components/switch";

const field =
  "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700";

/**
 * Per-site summary instructions: added to the summary prompt on a matching
 * domain or its subdomains (summaryPrompt in the side panel).
 */
export const DomainPromptsSettings = () => {
  const [prompts, setPrompts] = useState<DomainPrompt[]>([]);
  const [domain, setDomain] = useState("");
  const [prompt, setPrompt] = useState("");

  const reload = async () =>
    setPrompts((await generalSettingsStore.getSettings()).domainPrompts);

  useEffect(() => {
    void reload();
  }, []);

  const add = async () => {
    if (!domain.trim() || !prompt.trim()) return;
    // Adding a domain that's already there updates its prompt.
    await generalSettingsStore.addDomainPrompt(domain.trim(), prompt.trim());
    setDomain("");
    setPrompt("");
    await reload();
  };

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 text-left shadow-sm">
      <h2 className="text-xl font-semibold text-gray-800">
        {t("options_general_domainPrompts_title")}
      </h2>
      <p className="mb-4 text-sm text-gray-500">
        {t("options_general_domainPrompts_desc")}
      </p>
      <div className="mb-4 space-y-2">
        <input
          className={field}
          value={domain}
          placeholder={t("options_general_domainPrompts_domainPlaceholder")}
          onChange={(e) => setDomain(e.target.value)}
        />
        <textarea
          className={field}
          rows={3}
          value={prompt}
          placeholder={t("options_general_domainPrompts_promptPlaceholder")}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <Button onClick={() => void add()}>
          {prompts.some((p) => p.domain === domain.trim().toLowerCase())
            ? t("options_general_domainPrompts_update")
            : t("options_general_domainPrompts_add")}
        </Button>
      </div>
      {prompts.length === 0 ? (
        <p className="text-sm text-gray-400">
          {t("options_general_domainPrompts_empty")}
        </p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {prompts.map((p) => (
            <li key={p.id} className="flex items-start gap-3 py-3">
              <Switch
                checked={p.enabled}
                aria-label={p.domain}
                onCheckedChange={() =>
                  void generalSettingsStore
                    .toggleDomainPrompt(p.id)
                    .then(reload)
                }
              />
              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  setDomain(p.domain);
                  setPrompt(p.prompt);
                }}
              >
                <div className="text-sm font-medium text-gray-800">
                  {p.domain}
                </div>
                <div className="truncate text-xs text-gray-500">{p.prompt}</div>
              </button>
              <Button
                variant="ghost"
                onClick={() =>
                  void generalSettingsStore
                    .removeDomainPrompt(p.id)
                    .then(reload)
                }
              >
                {t("options_general_domainPrompts_remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
