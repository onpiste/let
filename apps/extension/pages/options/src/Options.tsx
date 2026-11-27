import { useEffect, useState } from "react";
import "@src/Options.css";
import { t } from "@onpiste/i18n";
import { withErrorBoundary } from "@onpiste/shared/lib/hoc/withErrorBoundary";
import { withSuspense } from "@onpiste/shared/lib/hoc/withSuspense";
import { APP_ROUTES } from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import { Code, Network, Plug, Settings, Shield, TrendingUp } from "lucide-react";
import { AnalyticsSettings } from "./components/AnalyticsSettings";
import { CustomCommandsManager } from "./components/CustomCommandsManager";
import { FirewallSettings } from "./components/FirewallSettings";
import { GeneralSettings } from "./components/GeneralSettings";
import { IntegrationsSettings } from "./components/IntegrationsSettings";
import { McpSettings } from "./components/McpSettings";
import { SchedulerSettings } from "./components/SchedulerSettings";

// import { ModelSettings } from "./components/ModelSettings";

type TabTypes =
  | "general"
  | "models"
  | "firewall"
  | "analytics"
  | "help"
  | "mcp"
  | "integrations"
  | "snippets"
  | "scheduler";

// Helper function to get initial tab from hash
const getInitialTab = (): TabTypes => {
  const hash = window.location.hash.slice(1).toLowerCase();
  const validTabs: TabTypes[] = [
    "general",
    // "models",
    "firewall",
    "analytics",
    "help",
    "mcp",
    "integrations",
    "snippets",
    "scheduler",
  ];
  if (hash && validTabs.includes(hash as TabTypes)) {
    return hash as TabTypes;
  }
  return "general";
};

const Options = () => {
  const [activeTab, setActiveTab] = useState<TabTypes>(getInitialTab);

  // Create TABS array inside component to make it reactive to language changes
  const TABS: { id: TabTypes; icon: React.ComponentType<{ className?: string }>; label: string }[] =
    [
      { id: "general", icon: Settings, label: t("options_tabs_general") },
      // { id: "models", icon: Cpu, label: t("options_tabs_models") },
      { id: "mcp", icon: Network, label: "MCP" },
      { id: "firewall", icon: Shield, label: t("options_tabs_firewall") },
      { id: "integrations", icon: Plug, label: t("options_tabs_integrations") },
      { id: "analytics", icon: TrendingUp, label: "Analytics" },
      { id: "snippets", icon: Code, label: t("options_tabs_snippets") },
      // { id: "scheduler", icon: Clock, label: "Scheduler" },
      // { id: "help", icon: FiHelpCircle, label: t("options_tabs_help") },
    ];

  // Handle URL hash for direct tab navigation (e.g., #snippets)
  useEffect(() => {
    const validTabs: TabTypes[] = [
      "general",
      "models",
      "firewall",
      "analytics",
      "help",
      "mcp",
      "integrations",
      "snippets",
      "scheduler",
    ];

    const updateTabFromHash = () => {
      // Get the hash from URL (removing the # symbol)
      const hash = window.location.hash.slice(1).toLowerCase();

      // Check if hash matches any valid tab ID
      if (hash && validTabs.includes(hash as TabTypes)) {
        setActiveTab(hash as TabTypes);
      } else if (!hash) {
        // If no hash, default to general
        setActiveTab("general");
      }
    };

    // Listen for hash changes
    window.addEventListener("hashchange", updateTabFromHash);

    return () => {
      window.removeEventListener("hashchange", updateTabFromHash);
    };
  }, []);

  const handleTabClick = (tabId: TabTypes) => {
    if (tabId === "help") {
      window.open(APP_ROUTES.DOCS, "_blank");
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
      // case "models":
      //   return <ModelSettings isDarkMode={false} />;
      case "firewall":
        return <FirewallSettings isDarkMode={false} />;
      case "mcp":
        return <McpSettings isDarkMode={false} />;
      case "integrations":
        return <IntegrationsSettings isDarkMode={false} />;
      case "analytics":
        return <AnalyticsSettings isDarkMode={false} />;
      case "snippets":
        return <CustomCommandsManager isDarkMode={false} />;
      case "scheduler":
        return <SchedulerSettings isDarkMode={false} />;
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
                  className="w-full justify-start gap-2 data-[active=true]:bg-sky-100 hover:bg-sky-100"
                >
                  {typeof item.icon === "string" ? (
                    <span className="flex size-4 items-center justify-center shrink-0">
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
  <div>Error Occurred</div>,
);
