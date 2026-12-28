import { useEffect, useState } from "react";

import { t } from "@runlet/extension-i18n";
import {
  AUTO_SUMMARY_PROMPT,
  generalSettingsStore
} from "@runlet/extension-storage";
import { Switch } from "@runlet/extension-ui/components/switch";

import { DomainPromptsSettings } from "./DomainPromptsSettings";
import { Card, field, Row } from "./settings-ui";

/**
 * Page summaries: the side panel's Summarize button and auto-summary
 * (pages/side-panel/src/use-auto-summary.ts), their prompt and the
 * per-site additions to it.
 */
export const SummarySettings = () => {
  const [auto, setAuto] = useState(false);
  const [prompt, setPrompt] = useState("");

  useEffect(() => {
    void generalSettingsStore.getSettings().then((s) => {
      setAuto(s.enableAutoSummary);
      setPrompt(s.customSummaryPrompt);
    });
  }, []);

  return (
    <div className="space-y-6">
      <Card
        title={t("options_tabs_summaries")}
        description={t("options_summaries_desc")}
      >
        <Row
          label={t("options_general_autoSummary")}
          hint={t("options_general_autoSummary_desc")}
          htmlFor="enableAutoSummary"
        >
          <Switch
            id="enableAutoSummary"
            checked={auto}
            onCheckedChange={(on) => {
              setAuto(on);
              void generalSettingsStore.updateSettings({
                enableAutoSummary: on
              });
            }}
          />
        </Row>
        <div>
          <label
            htmlFor="customSummaryPrompt"
            className="text-sm font-medium text-foreground"
          >
            {t("options_general_customSummaryPrompt")}
          </label>
          <p className="mb-2 text-sm text-muted-foreground">
            {t("options_general_customSummaryPrompt_desc")}
          </p>
          <textarea
            id="customSummaryPrompt"
            className={field}
            rows={4}
            value={prompt}
            placeholder={AUTO_SUMMARY_PROMPT}
            onChange={(e) => {
              setPrompt(e.target.value);
              void generalSettingsStore.updateSettings({
                customSummaryPrompt: e.target.value
              });
            }}
          />
        </div>
      </Card>
      <DomainPromptsSettings />
    </div>
  );
};
