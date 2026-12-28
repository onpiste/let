import { useCallback, useEffect, useState } from "react";

import { t } from "@runlet/extension-i18n";
import { firewallStore } from "@runlet/extension-storage";
import { Button } from "@runlet/extension-ui/components/button";
import { Switch } from "@runlet/extension-ui/components/switch";

import { Card, field, Row } from "./settings-ui";

type List = "allow" | "deny";

/** Which sites Runlet may open when it drives this browser. */
export const FirewallSettings = () => {
  const [enabled, setEnabled] = useState(true);
  const [lists, setLists] = useState<Record<List, string[]>>({
    allow: [],
    deny: []
  });
  const [list, setList] = useState<List>("deny");
  const [site, setSite] = useState("");

  const load = useCallback(async () => {
    const settings = await firewallStore.getFirewall();
    setEnabled(settings.enabled);
    setLists({ allow: settings.allowList, deny: settings.denyList });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const clean = site.trim().replace(/^https?:\/\//, "");
    if (!clean) return;
    await (list === "allow"
      ? firewallStore.addToAllowList(clean)
      : firewallStore.addToDenyList(clean));
    setSite("");
    await load();
  };

  const remove = async (url: string) => {
    await (list === "allow"
      ? firewallStore.removeFromAllowList(url)
      : firewallStore.removeFromDenyList(url));
    await load();
  };

  const entries = lists[list];
  return (
    <Card
      title={t("options_firewall_header")}
      description={t("options_firewall_desc")}
    >
      <Row label={t("options_firewall_enableToggle")} htmlFor="firewall">
        <Switch
          id="firewall"
          checked={enabled}
          onCheckedChange={async (on) => {
            await firewallStore.updateFirewall({ enabled: on });
            await load();
          }}
        />
      </Row>
      <div
        className={
          enabled ? "space-y-3" : "pointer-events-none space-y-3 opacity-50"
        }
      >
        <div className="inline-flex rounded-lg bg-muted p-1" role="group">
          {(["deny", "allow"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={list === l}
              onClick={() => setList(l)}
              className="aria-pressed:bg-card rounded-md px-3 py-1 text-sm text-muted-foreground aria-pressed:text-foreground aria-pressed:shadow-sm"
            >
              {t(
                l === "allow"
                  ? "options_firewall_allowList_header"
                  : "options_firewall_denyList_header"
              )}{" "}
              ({lists[l].length})
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <input
            className={field}
            value={site}
            onChange={(e) => setSite(e.target.value)}
            placeholder={t("options_firewall_placeholders_domainUrl")}
            aria-label={t("options_firewall_placeholders_domainUrl")}
          />
          <Button type="submit" disabled={!site.trim()}>
            {t("options_firewall_btnAdd")}
          </Button>
        </form>
        {entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t(
              list === "allow"
                ? "options_firewall_allowList_empty"
                : "options_firewall_denyList_empty"
            )}
          </p>
        ) : (
          <ul className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border">
            {entries.map((url) => (
              <li
                key={url}
                className="flex items-center justify-between px-3 py-2 text-sm text-foreground"
              >
                {url}
                <Button
                  size="sm"
                  variant="ghost"
                  className="hover:text-destructive text-muted-foreground"
                  onClick={() => void remove(url)}
                >
                  {t("options_firewall_btnRemove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
};
