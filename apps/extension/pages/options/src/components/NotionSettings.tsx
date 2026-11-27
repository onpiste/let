import { t } from "@onpiste/i18n";
import type { NotionSettingsConfig } from "@onpiste/storage";
import { DEFAULT_NOTION_SETTINGS, NotionService, notionSettingsStore } from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import { Switch } from "@workspace/ui/components/switch";
import { Check, Info, X } from "lucide-react";
import { useEffect, useState } from "react";

interface NotionSettingsProps {
  isDarkMode?: boolean;
  compact?: boolean; // Compact mode for use within IntegrationsSettings
}

type TestStatus = "idle" | "testing" | "success" | "error";

export const NotionSettings = ({ isDarkMode = false, compact = false }: NotionSettingsProps) => {
  const [settings, setSettings] = useState<NotionSettingsConfig>(DEFAULT_NOTION_SETTINGS);
  const [testStatus, setTestStatus] = useState<TestStatus>("idle");
  const [testError, setTestError] = useState<string>("");
  const [testWarnings, setTestWarnings] = useState<string[]>([]);
  const [showToken, setShowToken] = useState(false);

  useEffect(() => {
    // Load initial settings
    notionSettingsStore.getSettings().then(setSettings);
  }, []);

  const updateSetting = async <K extends keyof NotionSettingsConfig>(
    key: K,
    value: NotionSettingsConfig[K],
  ) => {
    // Optimistically update the local state
    setSettings((prevSettings) => ({ ...prevSettings, [key]: value }));

    // Update the store
    await notionSettingsStore.updateSettings({ [key]: value } as Partial<NotionSettingsConfig>);

    // Reset test status when token or parent page changes
    if (key === "integrationToken" || key === "parentPageId") {
      setTestStatus("idle");
      setTestError("");
      setTestWarnings([]);
    }
  };

  const testConnection = async () => {
    setTestStatus("testing");
    setTestError("");
    setTestWarnings([]);

    const result = await NotionService.validateConnection();

    if (result.valid) {
      setTestStatus("success");
      setTestWarnings(result.warnings || []);
      setTimeout(() => {
        setTestStatus("idle");
        setTestWarnings([]);
      }, 5000);
    } else {
      setTestStatus("error");
      setTestError(result.error || "Unknown error");
    }
  };

  return (
    <section className="space-y-6">
      {/* Main Settings Card */}
      <div
        className={`rounded-lg ${compact ? "" : `border ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"} p-6 shadow-sm`} text-left`}
      >
        {!compact && (
          <div className="mb-4">
            <div className="flex items-center gap-2">
              <h2 className={`text-xl ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
                {t("notion_settings_header")}
              </h2>
              {/* Tooltip trigger */}
              <div className="group relative inline-block">
                <button
                  type="button"
                  className={`flex items-center justify-center rounded-full p-1 ${isDarkMode ? "text-blue-400 hover:bg-slate-700" : "text-blue-500 hover:bg-blue-50"}`}
                  aria-label={t("notion_settings_instructions_title")}
                >
                  <Info className="h-4 w-4" />
                </button>
                {/* Tooltip content */}
                <div
                  className={`invisible absolute left-0 top-full z-50 mt-2 w-80 rounded-lg border p-4 text-left shadow-lg opacity-0 transition-all duration-200 group-hover:visible group-hover:opacity-100 ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"}`}
                >
                  <div className="mb-3 flex items-center gap-2">
                    <Info className={`h-4 w-4 ${isDarkMode ? "text-blue-400" : "text-blue-500"}`} />
                    <h3
                      className={`text-sm font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
                    >
                      {t("notion_settings_instructions_title")}
                    </h3>
                  </div>

                  <ol
                    className={`space-y-2 text-xs ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                  >
                    <li className="flex gap-2">
                      <span className="font-medium">{t("notion_settings_instructions_step1")}</span>
                    </li>
                    <li className="flex gap-2">
                      <span className="font-medium">{t("notion_settings_instructions_step2")}</span>
                    </li>
                  </ol>

                  {/* Auto-creation info box */}
                  <div
                    className={`mt-3 rounded-md border p-2 ${isDarkMode ? "border-green-700 bg-green-900/20" : "border-green-200 bg-green-50"}`}
                  >
                    <p className={`text-xs ${isDarkMode ? "text-green-200" : "text-green-800"}`}>
                      <strong>{t("notion_settings_auto_setup_title")}</strong>
                    </p>
                    <p
                      className={`mt-1 text-xs ${isDarkMode ? "text-green-300" : "text-green-700"}`}
                    >
                      {t("notion_settings_auto_setup_desc")}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <p className={`mt-1 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
              {t("notion_settings_desc")}
            </p>
          </div>
        )}

        <div className="space-y-4">
          {/* Enable Toggle */}
          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-base font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("notion_settings_enable")}
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                {t("notion_settings_enable_desc")}
              </p>
            </div>
            <Switch
              id="notionEnabled"
              checked={settings.enabled}
              onCheckedChange={(checked) => updateSetting("enabled", checked)}
              aria-label={t("notion_settings_enable")}
            />
          </div>

          {/* Integration Token */}
          <div className="space-y-2">
            <div>
              <h3
                className={`text-base font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("notion_settings_token")}
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                {t("notion_settings_token_desc")}
              </p>
            </div>
            <div className="relative">
              <input
                id="integrationToken"
                type={showToken ? "text" : "password"}
                value={settings.integrationToken}
                onChange={(e) => updateSetting("integrationToken", e.target.value)}
                placeholder={t("notion_settings_token_placeholder")}
                className={`w-full rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className={`absolute right-2 top-1/2 -translate-y-1/2 ${isDarkMode ? "text-gray-400 hover:text-gray-300" : "text-gray-500 hover:text-gray-700"}`}
              >
                {showToken ? "👁️" : "👁️‍🗨️"}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div>
              <h3
                className={`text-base font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("notion_settings_parent_page")}
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                {t("notion_settings_parent_page_desc")}
              </p>
            </div>
            <input
              id="parentPageId"
              type="text"
              value={settings.parentPageId}
              onChange={(e) => updateSetting("parentPageId", e.target.value)}
              placeholder={t("notion_settings_parent_page_placeholder")}
              className={`w-full rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          {/* Test Connection Button */}
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              type="button"
              onClick={testConnection}
              disabled={!settings.integrationToken || testStatus === "testing"}
            >
              {testStatus === "testing" ? t("notion_settings_testing") : t("notion_settings_test")}
            </Button>

            {/* Status Indicator */}
            {testStatus === "success" && (
              <div className="flex items-center gap-2 text-green-500">
                <Check className="h-5 w-5" />
                <span className="text-sm font-medium">{t("notion_settings_test_success")}</span>
              </div>
            )}

            {testStatus === "error" && (
              <div className="flex items-center gap-2 text-red-500">
                <X className="h-5 w-5" />
                <span className="text-sm font-medium">
                  {t("notion_settings_test_error", [testError])}
                </span>
              </div>
            )}
          </div>

          {/* Warnings display */}
          {testStatus === "success" && testWarnings.length > 0 && (
            <div
              className={`rounded-md border p-3 ${isDarkMode ? "border-yellow-700 bg-yellow-900/20" : "border-yellow-200 bg-yellow-50"}`}
            >
              <p
                className={`text-sm font-medium ${isDarkMode ? "text-yellow-200" : "text-yellow-800"}`}
              >
                Connection successful with warnings:
              </p>
              <ul
                className={`ml-5 mt-2 list-disc text-sm ${isDarkMode ? "text-yellow-300" : "text-yellow-700"}`}
              >
                {testWarnings.map((warning) => (
                  <li key={`notion-warning-${warning}`}>{warning}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
