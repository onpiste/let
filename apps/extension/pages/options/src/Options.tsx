import { Cpu, FileText, Network, Settings, Shield } from "lucide-react";

import "@src/Options.css";
import { useEffect, useState } from "react";

import { t } from "@cot/extension-i18n";
import { withErrorBoundary } from "@cot/extension-shared/lib/hoc/withErrorBoundary";
import { withSuspense } from "@cot/extension-shared/lib/hoc/withSuspense";
import { APP_ROUTES } from "@cot/extension-storage";
import { Button } from "@cot/extension-ui/components/button";

import { FirewallSettings } from "./components/FirewallSettings";
import { GeneralSettings } from "./components/GeneralSettings";
import { McpSettings } from "./components/McpSettings";
import { SnippetsSettings } from "./components/SnippetsSettings";

type TabTypes = "general" | "snippets" | "model" | "firewall" | "mcp";

const VALID_TABS = new Set<string>(["general", "snippets", "firewall", "mcp"]);

// Helper function to get initial tab from hash
const getInitialTab = (): TabTypes => {
  const hash = window.location.hash.slice(1).toLowerCase();
  return hash && VALID_TABS.has(hash) ? (hash as TabTypes) : "general";
};

const Options = () => {
  const [activeTab, setActiveTab] = useState<TabTypes>(getInitialTab);

  // Create TABS array inside component to make it reactive to language changes
  const TABS: {
    id: TabTypes;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
  }[] = [
    { id: "general", icon: Settings, label: t("options_tabs_general") },
    { id: "snippets", icon: FileText, label: t("options_tabs_snippets") },
    // The model and its keys are set in Cot, for every client at once.
    { id: "model", icon: Cpu, label: t("options_tabs_models") },
    { id: "mcp", icon: Network, label: "MCP" },
    { id: "firewall", icon: Shield, label: t("options_tabs_firewall") }
  ];

  // Handle URL hash for direct tab navigation (e.g., #snippets)
  useEffect(() => {
    const updateTabFromHash = () => {
      const hash = window.location.hash.slice(1).toLowerCase();
      if (hash && VALID_TABS.has(hash)) {
        setActiveTab(hash as TabTypes);
      } else if (!hash) {
        setActiveTab("general");
      }
    };

    window.addEventListener("hashchange", updateTabFromHash);
    return () => {
      window.removeEventListener("hashchange", updateTabFromHash);
    };
  }, []);

  const handleTabClick = (tabId: TabTypes) => {
    if (tabId === "model") {
      window.open(APP_ROUTES.DASHBOARD, "_blank");
    } else {
      setActiveTab(tabId);
      // Update URL hash for direct navigation support
      window.location.hash = tabId;
    }
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case "general":
        return <GeneralSettings isDarkMode={false} />;
      case "snippets":
        return <SnippetsSettings />;
      case "firewall":
        return <FirewallSettings isDarkMode={false} />;
      case "mcp":
        return <McpSettings isDarkMode={false} />;
      default:
        return null;
    }
  };

  return (
    <div className="flex min-h-screen min-w-[768px] bg-background text-foreground">
      {/* Vertical Navigation Bar */}
      <nav className="w-48 border-r border-border bg-muted/50">
        <div className="p-4">
          <ul className="space-y-2">
            {TABS.map((item) => (
              <li key={item.id}>
                <Button
                  variant="ghost"
                  onClick={() => handleTabClick(item.id)}
                  data-active={activeTab === item.id}
                  className="w-full justify-start gap-2 hover:bg-sky-100 data-[active=true]:bg-sky-100"
                >
                  {typeof item.icon === "string" ? (
                    <span className="flex size-4 shrink-0 items-center justify-center">
                      {item.icon}
                    </span>
                  ) : (
                    <item.icon className="size-4 shrink-0" />
                  )}
                  <span>{item.label}</span>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 p-6">
        <div>{renderTabContent()}</div>
      </main>
    </div>
  );
};

export default withErrorBoundary(
  withSuspense(Options, <div>Loading...</div>),
  <div>Error Occurred</div>
);
