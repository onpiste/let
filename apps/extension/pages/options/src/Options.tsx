import { ExternalLink, FileText, Globe, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";

import { t } from "@runlet/extension-i18n";
import { withErrorBoundary } from "@runlet/extension-shared/lib/hoc/withErrorBoundary";
import { withSuspense } from "@runlet/extension-shared/lib/hoc/withSuspense";
import { APP_ROUTES } from "@runlet/extension-storage";

import { BrowserSettings } from "./components/BrowserSettings";
import { SnippetsSettings } from "./components/SnippetsSettings";
import { SummarySettings } from "./components/SummarySettings";

type Tab = "summaries" | "snippets" | "browser";

const TABS: { id: Tab; icon: typeof Sparkles; label: () => string }[] = [
  {
    id: "summaries",
    icon: Sparkles,
    label: () => t("options_tabs_summaries")
  },
  { id: "snippets", icon: FileText, label: () => t("options_tabs_snippets") },
  { id: "browser", icon: Globe, label: () => t("options_tabs_browser") }
];

/** Older links (#general, #firewall) land on the tab that holds them now. */
const MOVED: Record<string, Tab> = {
  general: "summaries",
  firewall: "browser"
};

function tabFromHash(): Tab {
  const hash = window.location.hash.slice(1).toLowerCase();
  return TABS.find((tab) => tab.id === hash)?.id ?? MOVED[hash] ?? "summaries";
}

const CONTENT: Record<Tab, () => React.JSX.Element> = {
  summaries: SummarySettings,
  snippets: SnippetsSettings,
  browser: BrowserSettings
};

/**
 * The extension's own settings: only what is about this browser. The
 * model, reply language and everything else are Runlet settings, one link
 * away, shared by every Runlet app.
 */
const Options = () => {
  const [tab, setTab] = useState<Tab>(tabFromHash);

  useEffect(() => {
    const follow = () => setTab(tabFromHash());
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const Content = CONTENT[tab];
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <nav className="flex w-56 shrink-0 flex-col border-r border-border p-4">
        <div className="mb-6 flex items-center gap-2 px-2">
          <img
            src={chrome.runtime.getURL("icon-48.png")}
            alt=""
            className="size-7"
          />
          <span className="runlet-heading text-base font-semibold">
            {t("options_title")}
          </span>
        </div>
        <ul className="space-y-1">
          {TABS.map(({ id, icon: Icon, label }) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={tab === id ? "page" : undefined}
                className="hover:bg-accent aria-[current=page]:bg-accent flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              >
                <Icon className="size-4 shrink-0" />
                {label()}
              </a>
            </li>
          ))}
        </ul>
        <a
          href={APP_ROUTES.DASHBOARD}
          target="_blank"
          rel="noreferrer"
          className="hover:bg-accent mt-auto block rounded-lg border border-border px-3 py-2 text-sm"
        >
          <span className="flex items-center gap-1 font-medium text-foreground">
            {t("options_runletSettings")}
            <ExternalLink className="size-3.5" />
          </span>
          <span className="text-xs text-muted-foreground">
            {t("options_runletSettings_desc")}
          </span>
        </a>
      </nav>
      <main className="flex-1 overflow-y-auto p-8">
        <div className="mx-auto max-w-3xl">
          <Content />
        </div>
      </main>
    </div>
  );
};

export default withErrorBoundary(
  withSuspense(Options, <div>Loading…</div>),
  <div>Something went wrong.</div>
);
