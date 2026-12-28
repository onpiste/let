import { useEffect, useState } from "react";

import { t } from "@runlet/extension-i18n";
import {
  type DomainPrompt,
  generalSettingsStore
} from "@runlet/extension-storage";
import { Button } from "@runlet/extension-ui/components/button";
import { Switch } from "@runlet/extension-ui/components/switch";

import { Card, field } from "./settings-ui";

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
    <Card
      title={t("options_general_domainPrompts_title")}
      description={t("options_general_domainPrompts_desc")}
    >
      <div className="space-y-2">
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
        <Button
          disabled={!domain.trim() || !prompt.trim()}
          onClick={() => void add()}
        >
          {prompts.some((p) => p.domain === domain.trim().toLowerCase())
            ? t("options_general_domainPrompts_update")
            : t("options_general_domainPrompts_add")}
        </Button>
      </div>
      {prompts.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("options_general_domainPrompts_empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border">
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
                <div className="text-sm font-medium text-foreground">
                  {p.domain}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {p.prompt}
                </div>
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
    </Card>
  );
};
