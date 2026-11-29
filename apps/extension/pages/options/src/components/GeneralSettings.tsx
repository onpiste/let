import { useEffect, useState } from "react";

import { t } from "@cot/extension-i18n";
import {
  AUTO_SUMMARY_PROMPT,
  DEFAULT_GENERAL_SETTINGS,
  type GeneralSettingsConfig,
  generalSettingsStore,
  SUPPORTED_LANGUAGES
} from "@cot/extension-storage";
import { Switch } from "@cot/extension-ui/components/switch";

interface GeneralSettingsProps {
  isDarkMode?: boolean;
}

/**
 * Settings for when Cot drives this browser. Chat, model and keys are set
 * in Cot itself (the Model tab opens its settings).
 */
export const GeneralSettings = ({
  isDarkMode = false
}: GeneralSettingsProps) => {
  const [settings, setSettings] = useState<GeneralSettingsConfig>(
    DEFAULT_GENERAL_SETTINGS
  );

  useEffect(() => {
    void generalSettingsStore.getSettings().then(setSettings);
  }, []);

  const updateSetting = async <K extends keyof GeneralSettingsConfig>(
    key: K,
    value: GeneralSettingsConfig[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    await generalSettingsStore.updateSettings({ [key]: value });
    setSettings(await generalSettingsStore.getSettings());
  };

  const title = `text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`;
  const hint = `text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`;

  return (
    <section className="space-y-6">
      <div
        className={`rounded-lg border ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"} p-6 text-left shadow-sm`}
      >
        <h2
          className={`mb-4 text-lg font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
        >
          {t("options_general_header")}
        </h2>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className={title}>{t("options_general_homePageUrl")}</h3>
              <p className={hint}>{t("options_general_homePageUrl_desc")}</p>
            </div>
            <label htmlFor="homePageUrl" className="sr-only">
              {t("options_general_homePageUrl")}
            </label>
            <input
              id="homePageUrl"
              type="url"
              value={settings.homePageUrl}
              onChange={(e) => {
                const value = e.target.value.trim();
                void updateSetting(
                  "homePageUrl",
                  value || DEFAULT_GENERAL_SETTINGS.homePageUrl
                );
              }}
              placeholder={t("options_general_homePageUrl_placeholder")}
              className={`w-80 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3 className={title}>
                {t("options_general_displayHighlights")}
              </h3>
              <p className={hint}>
                {t("options_general_displayHighlights_desc")}
              </p>
            </div>
            <Switch
              id="displayHighlights"
              checked={settings.displayHighlights}
              onCheckedChange={(checked) =>
                void updateSetting("displayHighlights", checked)
              }
              aria-label={t("options_general_displayHighlights")}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3 className={title}>
                {t("options_general_defaultOutputLanguage")}
              </h3>
              <p className={hint}>
                {t("options_general_defaultOutputLanguage_desc")}
              </p>
            </div>
            <select
              id="defaultOutputLanguage"
              aria-label={t("options_general_defaultOutputLanguage")}
              value={settings.defaultOutputLanguage}
              onChange={(e) =>
                void updateSetting(
                  "defaultOutputLanguage",
                  // The options are exactly these codes.
                  e.target
                    .value as GeneralSettingsConfig["defaultOutputLanguage"]
                )
              }
              className={`w-48 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2 text-sm`}
            >
              <option value="auto">
                {t("options_general_defaultOutputLanguage_auto")}
              </option>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3 className={title}>{t("options_general_autoSummary")}</h3>
              <p className={hint}>{t("options_general_autoSummary_desc")}</p>
            </div>
            <Switch
              id="enableAutoSummary"
              checked={settings.enableAutoSummary}
              onCheckedChange={(checked) =>
                void updateSetting("enableAutoSummary", checked)
              }
              aria-label={t("options_general_autoSummary")}
            />
          </div>

          {settings.enableAutoSummary && (
            <div className="flex flex-col">
              <label htmlFor="customSummaryPrompt" className={`${title} mb-2`}>
                {t("options_general_customSummaryPrompt")}
              </label>
              <textarea
                id="customSummaryPrompt"
                value={settings.customSummaryPrompt}
                onChange={(e) =>
                  void updateSetting("customSummaryPrompt", e.target.value)
                }
                placeholder={AUTO_SUMMARY_PROMPT}
                rows={3}
                className={`w-full rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2 text-sm`}
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
