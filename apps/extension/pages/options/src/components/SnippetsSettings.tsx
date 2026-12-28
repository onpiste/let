import { useEffect, useState } from "react";

import { t } from "@runlet/extension-i18n";
import {
  type GeneralCustomCommand,
  generalSettingsStore
} from "@runlet/extension-storage";
import { Button } from "@runlet/extension-ui/components/button";
import { Switch } from "@runlet/extension-ui/components/switch";

import { Card, field } from "./settings-ui";

type Draft = {
  id: string | null;
  command: string;
  description: string;
  prompt: string;
};

const EMPTY: Draft = { id: null, command: "", description: "", prompt: "" };

/**
 * Snippets: `@command` prompts the side panel runs on the open page, as
 * buttons in its page bar or typed as `@command more text`. A template can
 * use {{pageTitle}}, {{pageUrl}}, {{pageContent}} and {{userInput}}.
 */
export const SnippetsSettings = () => {
  const [snippets, setSnippets] = useState<GeneralCustomCommand[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    void generalSettingsStore
      .getSettings()
      .then((s) => setSnippets(s.customCommands));
  }, []);

  const save = async (next: GeneralCustomCommand[]) => {
    setSnippets(next);
    await generalSettingsStore.updateSettings({ customCommands: next });
  };

  const submit = async () => {
    if (!draft) return;
    const command = `@${draft.command.trim().replace(/^[@/]/, "").replace(/\s+/g, "-")}`;
    if (command === "@")
      return setProblem(t("options_customCommands_validation_commandRequired"));
    if (!draft.prompt.trim())
      return setProblem(t("options_customCommands_validation_promptRequired"));
    const taken = snippets.some(
      (s) => s.command === command && s.id !== draft.id
    );
    if (taken) return setProblem(`${command} already exists.`);
    const fields = {
      command,
      description: draft.description.trim(),
      prompt: draft.prompt
    };
    await save(
      draft.id
        ? snippets.map((s) => (s.id === draft.id ? { ...s, ...fields } : s))
        : [
            ...snippets,
            {
              id: crypto.randomUUID(),
              enabled: true,
              createdAt: Date.now(),
              ...fields
            }
          ]
    );
    setDraft(null);
    setProblem(null);
  };

  return (
    <Card
      title={t("options_customCommands_title")}
      description={t("options_customCommands_desc")}
      action={
        !draft && (
          <Button onClick={() => setDraft(EMPTY)}>
            {t("options_customCommands_add")}
          </Button>
        )
      }
    >
      {draft && (
        <div className="space-y-2 rounded-xl border border-border bg-muted p-4">
          <input
            className={field}
            value={draft.command}
            placeholder={t("options_customCommands_commandPlaceholder")}
            onChange={(e) => setDraft({ ...draft, command: e.target.value })}
          />
          <input
            className={field}
            value={draft.description}
            placeholder={t("options_customCommands_descriptionPlaceholder")}
            onChange={(e) =>
              setDraft({ ...draft, description: e.target.value })
            }
          />
          <textarea
            className={field}
            rows={4}
            value={draft.prompt}
            placeholder={t("options_customCommands_promptPlaceholder")}
            onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
          />
          {problem && <p className="text-destructive text-sm">{problem}</p>}
          <div className="flex gap-2">
            <Button onClick={() => void submit()}>
              {t("options_customCommands_save")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setProblem(null);
              }}
            >
              {t("options_customCommands_cancel")}
            </Button>
          </div>
        </div>
      )}

      <ul className="divide-y divide-border">
        {snippets.map((s) => (
          <li key={s.id} className="flex items-start gap-3 py-3">
            <Switch
              checked={s.enabled}
              aria-label={t("options_customCommands_enabled")}
              onCheckedChange={(enabled) =>
                void save(
                  snippets.map((x) => (x.id === s.id ? { ...x, enabled } : x))
                )
              }
            />
            <div className="min-w-0 flex-1">
              <div className="font-mono text-sm font-medium text-foreground">
                {s.command}
              </div>
              {s.description && (
                <div className="text-xs text-muted-foreground">
                  {s.description}
                </div>
              )}
              <div className="truncate text-xs text-muted-foreground/70">
                {s.prompt}
              </div>
            </div>
            <Button
              variant="ghost"
              onClick={() =>
                setDraft({
                  id: s.id,
                  command: s.command,
                  description: s.description,
                  prompt: s.prompt
                })
              }
            >
              {t("options_customCommands_edit")}
            </Button>
            {!s.readonly && (
              <Button
                variant="ghost"
                onClick={() => {
                  if (window.confirm(t("options_customCommands_deleteConfirm")))
                    void save(snippets.filter((x) => x.id !== s.id));
                }}
              >
                {t("options_customCommands_delete")}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
};
