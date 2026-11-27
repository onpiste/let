import { t } from "@onpiste/i18n";
import type { LogseqSettingsConfig } from "@onpiste/storage";
import { DEFAULT_LOGSEQ_SETTINGS, LogseqService, logseqSettingsStore } from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import { Switch } from "@workspace/ui/components/switch";
import { Check, Info, X } from "lucide-react";
import { useEffect, useState } from "react";

interface LogseqSettingsProps {
  isDarkMode?: boolean;
  compact?: boolean;
}

type TestStatus = "idle" | "testing" | "success" | "error";

export const LogseqSettings = ({ isDarkMode = false, compact = false }: LogseqSettingsProps) => {
  const [settings, setSettings] = useState<LogseqSettingsConfig>(DEFAULT_LOGSEQ_SETTINGS);
  const [testStatus, setTestStatus] = useState<TestStatus>("idle");
  const [testError, setTestError] = useState("");
  const [showToken, setShowToken] = useState(false);

  useEffect(() => {
    logseqSettingsStore.getSettings().then(setSettings);
  }, []);

  const updateSetting = async <K extends keyof LogseqSettingsConfig>(
    key: K,
    value: LogseqSettingsConfig[K],
  ) => {
    setSettings((prevSettings) => ({ ...prevSettings, [key]: value }));
    await logseqSettingsStore.updateSettings({ [key]: value } as Partial<LogseqSettingsConfig>);

    if (key === "apiUrl" || key === "authToken") {
      setTestStatus("idle");
      setTestError("");
    }
  };

  const testConnection = async () => {
    setTestStatus("testing");
    setTestError("");

    const result = await LogseqService.validateConnection();
    if (result.valid) {
      setTestStatus("success");
      setTimeout(() => setTestStatus("idle"), 5000);
      return;
    }

    setTestStatus("error");
    setTestError(result.error || "Unknown error");
  };

  return (
    <section className="space-y-6">
      <div
        className={`rounded-lg ${compact ? "" : `border ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"} p-6 shadow-sm`} text-left`}
      >
        {!compact && (
          <div className="mb-4">
            <div className="flex items-center gap-2">
              <h2 className={`text-xl ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
                Logseq
              </h2>
              {/* Tooltip with setup instructions */}
              <div className="group relative inline-block">
                <button
                  type="button"
                  className={`flex items-center justify-center rounded-full p-1 ${isDarkMode ? "text-blue-400 hover:bg-slate-700" : "text-blue-500 hover:bg-blue-50"}`}
                  aria-label="Logseq setup instructions"
                >
                  <Info className="h-4 w-4" />
                </button>
                <div
                  className={`invisible absolute left-0 top-full z-50 mt-2 w-80 rounded-lg border p-4 text-left shadow-lg opacity-0 transition-all duration-200 group-hover:visible group-hover:opacity-100 ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"}`}
                >
                  <div className="mb-3 flex items-center gap-2">
                    <Info className={`h-4 w-4 ${isDarkMode ? "text-blue-400" : "text-blue-500"}`} />
                    <h3
                      className={`text-sm font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
                    >
                      Setup Instructions
                    </h3>
                  </div>
                  <ol
                    className={`list-decimal space-y-2 pl-4 text-xs ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
                  >
                    <li>Open Logseq Settings &gt; Advanced &gt; Enable Developer Mode</li>
                    <li>Enable &quot;HTTP APIs Server&quot; in Features settings</li>
                    <li>Open Authorization tokens dialog and create a new token</li>
                    <li>Paste the token below</li>
                  </ol>
                </div>
              </div>
            </div>
            <p className={`mt-1 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
              Save chat history directly to Logseq via its local HTTP API.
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
                Enable Logseq sync
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                Allow @logseq command to send messages to your Logseq graph.
              </p>
            </div>
            <Switch
              id="logseqEnabled"
              checked={settings.enabled}
              onCheckedChange={(checked) => updateSetting("enabled", checked)}
              aria-label="Enable Logseq sync"
            />
          </div>

          {/* API URL */}
          <div className="space-y-2">
            <div>
              <h3
                className={`text-base font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                API URL
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                Logseq local HTTP API endpoint. Default: http://127.0.0.1:12315
              </p>
            </div>
            <input
              id="logseqApiUrl"
              type="text"
              value={settings.apiUrl}
              onChange={(e) => updateSetting("apiUrl", e.target.value)}
              placeholder="http://127.0.0.1:12315"
              className={`w-full rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            />
          </div>

          {/* Authorization Token */}
          <div className="space-y-2">
            <div>
              <h3
                className={`text-base font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                Authorization Token
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                Token created in Logseq &gt; Settings &gt; Features &gt; Authorization tokens.
              </p>
            </div>
            <div className="relative">
              <input
                id="logseqAuthToken"
                type={showToken ? "text" : "password"}
                value={settings.authToken}
                onChange={(e) => updateSetting("authToken", e.target.value)}
                placeholder="Enter your Logseq authorization token"
                className={`w-full rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2 pr-10`}
              />
              <button
                type="button"
                onClick={() => setShowToken(!showToken)}
                className={`absolute right-2 top-1/2 -translate-y-1/2 text-sm ${isDarkMode ? "text-gray-400 hover:text-gray-300" : "text-gray-500 hover:text-gray-700"}`}
              >
                {showToken ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {/* Test Connection */}
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              type="button"
              onClick={testConnection}
              disabled={!settings.apiUrl || !settings.authToken || testStatus === "testing"}
            >
              {testStatus === "testing" ? t("notion_settings_testing") : t("notion_settings_test")}
            </Button>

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
        </div>
      </div>
    </section>
  );
};
