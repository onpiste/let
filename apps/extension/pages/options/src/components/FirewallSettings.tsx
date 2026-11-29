import { useCallback, useEffect, useState } from "react";

import { t } from "@cot/extension-i18n";
import { firewallStore } from "@cot/extension-storage";
import { Button } from "@cot/extension-ui/components/button";
import { Switch } from "@cot/extension-ui/components/switch";

interface FirewallSettingsProps {
  isDarkMode: boolean;
}

export const FirewallSettings = ({ isDarkMode }: FirewallSettingsProps) => {
  const [isEnabled, setIsEnabled] = useState(true);
  const [allowList, setAllowList] = useState<string[]>([]);
  const [denyList, setDenyList] = useState<string[]>([]);
  const [newUrl, setNewUrl] = useState("");
  const [activeList, setActiveList] = useState<"allow" | "deny">("allow");

  const loadFirewallSettings = useCallback(async () => {
    const settings = await firewallStore.getFirewall();
    setIsEnabled(settings.enabled);
    setAllowList(settings.allowList);
    setDenyList(settings.denyList);
  }, []);

  useEffect(() => {
    loadFirewallSettings();
  }, [loadFirewallSettings]);

  const handleToggleFirewall = async () => {
    await firewallStore.updateFirewall({ enabled: !isEnabled });
    await loadFirewallSettings();
  };

  const handleAddUrl = async () => {
    // Remove http:// or https:// prefixes
    const cleanUrl = newUrl.trim().replace(/^https?:\/\//, "");
    if (!cleanUrl) {
      return;
    }

    if (activeList === "allow") {
      await firewallStore.addToAllowList(cleanUrl);
    } else {
      await firewallStore.addToDenyList(cleanUrl);
    }
    await loadFirewallSettings();
    setNewUrl("");
  };

  const handleRemoveUrl = async (url: string, listType: "allow" | "deny") => {
    if (listType === "allow") {
      await firewallStore.removeFromAllowList(url);
    } else {
      await firewallStore.removeFromDenyList(url);
    }
    await loadFirewallSettings();
  };

  return (
    <section className="space-y-6">
      <div
        className={`rounded-lg border ${isDarkMode ? "border-slate-700" : "border-blue-100"} p-6 text-left shadow-sm`}
      >
        <h2
          className={`mb-4 text-lg font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
        >
          {t("options_firewall_header")}
        </h2>

        <div className="space-y-6">
          <div
            className={`my-6 rounded-lg border p-4 ${isDarkMode ? "border-slate-700 bg-slate-700" : "border-gray-200 bg-gray-100"}`}
          >
            <div className="flex items-center justify-between">
              <label
                htmlFor="toggle-firewall"
                className={`text-sm font-medium ${isDarkMode ? "text-gray-200" : "text-gray-700"}`}
              >
                {t("options_firewall_enableToggle")}
              </label>
              <Switch
                id="toggle-firewall"
                checked={isEnabled}
                onCheckedChange={handleToggleFirewall}
                aria-label={t("options_firewall_toggleFirewall_a11y")}
              />
            </div>
          </div>

          <div className="mt-10 mb-6 flex items-center justify-between">
            <div className="flex space-x-2">
              <Button
                size="sm"
                variant={activeList === "allow" ? "default" : "secondary"}
                onClick={() => setActiveList("allow")}
              >
                {t("options_firewall_allowList_header")}
              </Button>
              <Button
                size="sm"
                variant={activeList === "deny" ? "default" : "secondary"}
                onClick={() => setActiveList("deny")}
              >
                {t("options_firewall_denyList_header")}
              </Button>
            </div>
          </div>

          <div className="mb-4 flex space-x-2">
            <input
              id="url-input"
              type="text"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  handleAddUrl();
                }
              }}
              placeholder={t("options_firewall_placeholders_domainUrl")}
              className={`flex-1 rounded-md border px-3 py-2 text-sm ${
                isDarkMode
                  ? "border-gray-600 bg-slate-700 text-white"
                  : "border-gray-300 bg-white text-gray-700"
              }`}
            />
            <Button size="sm" onClick={handleAddUrl}>
              {t("options_firewall_btnAdd")}
            </Button>
          </div>

          <div className="max-h-64 overflow-y-auto">
            {activeList === "allow" ? (
              allowList.length > 0 ? (
                <ul className="space-y-2">
                  {allowList.map((url) => (
                    <li
                      key={url}
                      className={`flex items-center justify-between rounded-md p-2 pr-0 ${
                        isDarkMode ? "bg-slate-700" : "bg-gray-100"
                      }`}
                    >
                      <span
                        className={`text-sm ${isDarkMode ? "text-gray-200" : "text-gray-700"}`}
                      >
                        {url}
                      </span>
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleRemoveUrl(url, "allow")}
                        className="rounded-l-none"
                      >
                        {t("options_firewall_btnRemove")}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p
                  className={`text-center text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
                >
                  {t("options_firewall_allowList_empty")}
                </p>
              )
            ) : denyList.length > 0 ? (
              <ul className="space-y-2">
                {denyList.map((url) => (
                  <li
                    key={url}
                    className={`flex items-center justify-between rounded-md p-2 pr-0 ${
                      isDarkMode ? "bg-slate-700" : "bg-gray-100"
                    }`}
                  >
                    <span
                      className={`text-sm ${isDarkMode ? "text-gray-200" : "text-gray-700"}`}
                    >
                      {url}
                    </span>
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => handleRemoveUrl(url, "deny")}
                      className="rounded-l-none"
                    >
                      {t("options_firewall_btnRemove")}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p
                className={`text-center text-sm ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                {t("options_firewall_denyList_empty")}
              </p>
            )}
          </div>
        </div>
      </div>

      <div
        className={`rounded-lg border ${isDarkMode ? "border-slate-700" : "border-blue-100"} p-6 text-left shadow-sm`}
      >
        <h2
          className={`mb-4 text-lg font-medium ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
        >
          {t("options_firewall_howItWorks_header")}
        </h2>
        <ul
          className={`list-disc space-y-2 pl-5 text-left text-sm ${isDarkMode ? "text-gray-300" : "text-gray-600"}`}
        >
          {t("options_firewall_howItWorks")
            .split("\n")
            .map((rule, index) => (
              <li key={index + rule}>{rule}</li>
            ))}
        </ul>
      </div>
    </section>
  );
};
