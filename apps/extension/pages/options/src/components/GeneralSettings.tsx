import { t } from "@onpiste/i18n";
import {
  DEFAULT_GENERAL_SETTINGS,
  type GeneralSettingsConfig,
  generalSettingsStore,
  NanoAiService,
  SUPPORTED_LANGUAGES,
} from "@onpiste/storage";
import { Switch } from "@workspace/ui/components/switch";
import { useEffect, useState } from "react";
import { DomainPromptsManager } from "./DomainPromptsManager";

interface GeneralSettingsProps {
  isDarkMode?: boolean;
}

export const GeneralSettings = ({ isDarkMode = false }: GeneralSettingsProps) => {
  const [settings, setSettings] = useState<GeneralSettingsConfig>(DEFAULT_GENERAL_SETTINGS);
  const [nanoAiAvailable, setNanoAiAvailable] = useState(false);

  useEffect(() => {
    // Load initial settings
    generalSettingsStore.getSettings().then(setSettings);

    // Check if Nano AI is available
    const checkNanoAiAvailability = async () => {
      const isAvailable = NanoAiService.isAvailable();
      setNanoAiAvailable(isAvailable);

      // If Nano AI becomes unavailable and Built-in AI is enabled, disable it
      if (!isAvailable && settings.enableBuiltInAI) {
        await generalSettingsStore.updateSettings({ enableBuiltInAI: false });
        const latestSettings = await generalSettingsStore.getSettings();
        setSettings(latestSettings);
      }
    };

    // Initial check
    checkNanoAiAvailability();

    // Set up periodic check for Nano AI availability (every 5 seconds)
    const interval = setInterval(checkNanoAiAvailability, 5000);

    return () => clearInterval(interval);
  }, []);

  const updateSetting = async <K extends keyof GeneralSettingsConfig>(
    key: K,
    value: GeneralSettingsConfig[K],
  ) => {
    // Prevent enabling Built-in AI if Nano AI is not available
    if (key === "enableBuiltInAI" && value === true && !nanoAiAvailable) {
      return;
    }

    // Optimistically update the local state for responsiveness
    setSettings((prevSettings) => ({ ...prevSettings, [key]: value }));

    // Call the store to update the setting
    await generalSettingsStore.updateSettings({ [key]: value } as Partial<GeneralSettingsConfig>);

    // After the store update (which might have side effects, e.g., useVision affecting displayHighlights),
    // fetch the latest settings from the store and update the local state again to ensure UI consistency.
    const latestSettings = await generalSettingsStore.getSettings();
    setSettings(latestSettings);
  };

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
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                Enable Auto Summary
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                Automatically generate page summary when opening the extension
              </p>
            </div>
            <Switch
              id="enableAutoSummary"
              checked={settings.enableAutoSummary}
              onCheckedChange={(checked) => updateSetting("enableAutoSummary", checked)}
              aria-label="Enable Auto Summary"
            />
          </div>

          {settings.enableAutoSummary && (
            <>
              <div className="flex flex-col">
                <h3
                  className={`mb-1 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                >
                  {t("options_general_customSummaryPrompt")}
                </h3>
                <p className={`mb-2 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                  {t("options_general_customSummaryPrompt_desc")}
                </p>
                <textarea
                  value={settings.customSummaryPrompt}
                  onChange={(e) => updateSetting("customSummaryPrompt", e.target.value)}
                  placeholder={t("options_general_customSummaryPrompt_placeholder")}
                  rows={3}
                  className={`w-full rounded-md border px-3 py-2 text-sm ${
                    isDarkMode
                      ? "border-gray-600 bg-slate-700 text-white"
                      : "border-gray-300 bg-white text-gray-700"
                  }`}
                />
              </div>

              <DomainPromptsManager isDarkMode={isDarkMode} />
            </>
          )}

          {/* <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_uiLanguage")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_uiLanguage_desc")}
              </p>
            </div>
            <label htmlFor="uiLanguage" className="sr-only">
              {t("options_general_uiLanguage")}
            </label>
            <select
              id="uiLanguage"
              value={settings.uiLanguage}
              onChange={(e) => updateSetting("uiLanguage", e.target.value as any)}
              className={`w-32 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            >
              {SUPPORTED_UI_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div> */}

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_defaultOutputLanguage")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_defaultOutputLanguage_desc")}
              </p>
            </div>
            <label htmlFor="defaultOutputLanguage" className="sr-only">
              {t("options_general_defaultOutputLanguage")}
            </label>
            <select
              id="defaultOutputLanguage"
              value={settings.defaultOutputLanguage}
              onChange={(e) => updateSetting("defaultOutputLanguage", e.target.value as any)}
              className={`w-32 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            >
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_homePageUrl")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_homePageUrl_desc")}
              </p>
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
                updateSetting("homePageUrl", value || DEFAULT_GENERAL_SETTINGS.homePageUrl);
              }}
              placeholder={t("options_general_homePageUrl_placeholder")}
              className={`w-80 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_enableBuiltInAI")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_enableBuiltInAI_desc")}
              </p>
            </div>
            <Switch
              id="enableBuiltInAI"
              checked={settings.enableBuiltInAI}
              disabled={!nanoAiAvailable}
              onCheckedChange={(checked) => updateSetting("enableBuiltInAI", checked)}
              aria-label={t("options_general_enableBuiltInAI")}
            />
          </div>

          {/* Show warning when Nano AI is not available */}
          {!nanoAiAvailable && (
            <div
              className={`rounded-md border ${isDarkMode ? "border-yellow-700 bg-yellow-900/20" : "border-yellow-200 bg-yellow-50"} p-3`}
            >
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg
                    className={`h-5 w-5 ${isDarkMode ? "text-yellow-400" : "text-yellow-600"}`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z"
                      clipRule="evenodd"
                    />
                  </svg>
                </div>
                <div className="ml-3">
                  <p
                    className={`text-sm font-medium ${isDarkMode ? "text-yellow-200" : "text-yellow-800"}`}
                  >
                    Chrome Nano AI is not available
                  </p>
                  <p
                    className={`mt-1 text-sm ${isDarkMode ? "text-yellow-300" : "text-yellow-700"}`}
                  >
                    Please ensure you are using Chrome 138+ with AI features enabled. The "Enable
                    Built-in AI" option has been disabled.
                  </p>
                </div>
              </div>
            </div>
          )}
          {/* <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_maxSteps")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_maxSteps_desc")}
              </p>
            </div>
            <label htmlFor="maxSteps" className="sr-only">
              {t("options_general_maxSteps")}
            </label>
            <input
              id="maxSteps"
              type="number"
              min={1}
              max={50}
              value={settings.maxSteps}
              onChange={(e) => updateSetting("maxSteps", Number.parseInt(e.target.value, 10))}
              className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_maxActions")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_maxActions_desc")}
              </p>
            </div>
            <label htmlFor="maxActionsPerStep" className="sr-only">
              {t("options_general_maxActions")}
            </label>
            <input
              id="maxActionsPerStep"
              type="number"
              min={1}
              max={50}
              value={settings.maxActionsPerStep}
              onChange={(e) =>
                updateSetting("maxActionsPerStep", Number.parseInt(e.target.value, 10))
              }
              className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_maxFailures")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_maxFailures_desc")}
              </p>
            </div>
            <label htmlFor="maxFailures" className="sr-only">
              {t("options_general_maxFailures")}
            </label>
            <input
              id="maxFailures"
              type="number"
              min={1}
              max={10}
              value={settings.maxFailures}
              onChange={(e) => updateSetting("maxFailures", Number.parseInt(e.target.value, 10))}
              className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_displayHighlights")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_displayHighlights_desc")}
              </p>
            </div>
            <Switch
              id="displayHighlights"
              checked={settings.displayHighlights}
              onCheckedChange={(checked) => updateSetting("displayHighlights", checked)}
              aria-label={t("options_general_displayHighlights")}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_planningInterval")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_planningInterval_desc")}
              </p>
            </div>
            <label htmlFor="planningInterval" className="sr-only">
              {t("options_general_planningInterval")}
            </label>
            <input
              id="planningInterval"
              type="number"
              min={1}
              max={20}
              value={settings.planningInterval}
              onChange={(e) =>
                updateSetting("planningInterval", Number.parseInt(e.target.value, 10))
              }
              className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_minWaitPageLoad")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_minWaitPageLoad_desc")}
              </p>
            </div>
            <div className="flex items-center space-x-2">
              <label htmlFor="minWaitPageLoad" className="sr-only">
                {t("options_general_minWaitPageLoad")}
              </label>
              <input
                id="minWaitPageLoad"
                type="number"
                min={250}
                max={5000}
                step={50}
                value={settings.minWaitPageLoad}
                onChange={(e) =>
                  updateSetting("minWaitPageLoad", Number.parseInt(e.target.value, 10))
                }
                className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_general_replayHistoricalTasks")}
              </h3>
              <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_general_replayHistoricalTasks_desc")}
              </p>
            </div>
            <Switch
              id="replayHistoricalTasks"
              checked={settings.replayHistoricalTasks}
              onCheckedChange={(checked) => updateSetting("replayHistoricalTasks", checked)}
              aria-label={t("options_general_replayHistoricalTasks")}
            />
          </div> */}
        </div>
      </div>
    </section>
  );
};
