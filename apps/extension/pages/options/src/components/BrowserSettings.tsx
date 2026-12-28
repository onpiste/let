import { useEffect, useState } from "react";

import { t } from "@runlet/extension-i18n";
import {
  DEFAULT_GENERAL_SETTINGS,
  generalSettingsStore
} from "@runlet/extension-storage";
import { Switch } from "@runlet/extension-ui/components/switch";

import { FirewallSettings } from "./FirewallSettings";
import { Card, field, Row } from "./settings-ui";

/** How Runlet behaves when it drives this browser (BrowserLink), and where. */
export const BrowserSettings = () => {
  const [highlights, setHighlights] = useState(
    DEFAULT_GENERAL_SETTINGS.displayHighlights
  );
  const [home, setHome] = useState(DEFAULT_GENERAL_SETTINGS.homePageUrl);

  useEffect(() => {
    void generalSettingsStore.getSettings().then((s) => {
      setHighlights(s.displayHighlights);
      setHome(s.homePageUrl);
    });
  }, []);

  return (
    <div className="space-y-6">
      <Card
        title={t("options_browser_header")}
        description={t("options_browser_desc")}
      >
        <Row
          label={t("options_general_displayHighlights")}
          hint={t("options_general_displayHighlights_desc")}
          htmlFor="displayHighlights"
        >
          <Switch
            id="displayHighlights"
            checked={highlights}
            onCheckedChange={(on) => {
              setHighlights(on);
              void generalSettingsStore.updateSettings({
                displayHighlights: on
              });
            }}
          />
        </Row>
        <Row
          label={t("options_general_homePageUrl")}
          hint={t("options_general_homePageUrl_desc")}
          htmlFor="homePageUrl"
        >
          <input
            id="homePageUrl"
            type="url"
            className={`${field} max-w-72`}
            value={home}
            placeholder={t("options_general_homePageUrl_placeholder")}
            onChange={(e) => setHome(e.target.value)}
            // Saved when done, so a half-typed address is never used.
            onBlur={() => {
              const value = home.trim() || DEFAULT_GENERAL_SETTINGS.homePageUrl;
              setHome(value);
              void generalSettingsStore.updateSettings({ homePageUrl: value });
            }}
          />
        </Row>
      </Card>
      <FirewallSettings />
    </div>
  );
};
