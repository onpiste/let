import { useCallback, useEffect, useMemo, useState } from "react";

import { ChatPage } from "@runlet/chat/chat/chat-page";
import { ThemeToggle } from "@runlet/chat/components/theme-toggle";
import { greeting } from "@runlet/chat/lib/greeting";
import type { ChatHost } from "@runlet/chat/lib/host";
import { API_URL, extensionAuthStore } from "@runlet/extension-storage";
import { inboxPath, type User } from "@runlet/shared";

import { slashCommands } from "./commands";
import { PageBar } from "./page-bar";
import { fetchRunletUser } from "./runlet-connection";
import { useAutoSummary } from "./use-auto-summary";
import { usePageAsk } from "./use-page-ask";

function openInRunlet(path: string) {
  void chrome.tabs.create({ url: `${API_URL}${path}` });
}

/**
 * The side panel is Runlet's own chat (@runlet/chat), the same conversations as
 * on web and iOS. Settings, tasks and the inbox open in Runlet's web app.
 * Mirrors apps/web/src/app.tsx and pages/sign-in-page.tsx.
 */
export function App() {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const ask = usePageAsk();
  useAutoSummary(Boolean(user), ask.showPage);
  // The panel sits next to a page: onpiste's Ask mode, summary and
  // snippets, answered by Runlet from the page's text (use-page-ask.ts).
  const host = useMemo<ChatHost>(
    () => ({
      commands: slashCommands(ask),
      accessory: <PageBar ask={ask} />,
      placeholder: ask.askMode ? "Ask about this page…" : undefined,
      prepareSend: ask.prepareSend,
      outgoing: ask.outgoing,
      onOutgoingSent: ask.onOutgoingSent,
      openChat: ask.openChat,
      // The panel's CSP stops a srcdoc frame's scripts; the manifest's
      // sandboxed page runs them (chrome-extension/public/artifact.html).
      artifactFrame: chrome.runtime.getURL("artifact.html")
    }),
    [ask]
  );

  const refresh = useCallback(() => {
    fetchRunletUser()
      .then((u) => {
        setUser(u);
        setError(null);
      })
      .catch((e: unknown) => setError(String(e)));
  }, []);

  useEffect(() => {
    refresh();
    // Sign-in and sign-out happen in the service worker; follow the store.
    return extensionAuthStore.subscribe(refresh);
  }, [refresh]);

  const signIn = async () => {
    setSigningIn(true);
    // Trust boundary: the service worker's handleAuthMessage response.
    const result = (await chrome.runtime.sendMessage({
      type: "AUTH_LOGIN"
    })) as { success?: boolean; error?: string } | undefined;
    setSigningIn(false);
    if (result?.success) refresh();
    else if (result?.error) setError(result.error);
  };

  const signOut = async () => {
    await chrome.runtime.sendMessage({ type: "AUTH_LOGOUT" });
    setUser(null);
  };

  if (user === undefined && !error) return <div className="app" />;
  if (!user) {
    return (
      <div className="app">
        <header className="topbar">
          <strong>Runlet</strong>
          <ThemeToggle />
        </header>
        <main className="scroll">
          <div className="column">
            <div className="hero">
              <h1 className="hero-title">{greeting()}</h1>
              <p className="hero-sub">
                I'm Runlet, your personal assistant. Sign in to chat here and
                let me use this browser.
              </p>
              {error && <p className="hero-sub">{error}</p>}
              <button
                type="button"
                className="signin-btn"
                disabled={signingIn}
                onClick={() => void signIn()}
              >
                Sign in with Google
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }
  return (
    <ChatPage
      user={user}
      draft=""
      host={host}
      onSignOut={() => void signOut()}
      onAuthCheck={refresh}
      onOpenSettings={() => openInRunlet("/settings")}
      onOpenTasks={() => openInRunlet("/tasks")}
      onOpenEmail={(id) => openInRunlet(inboxPath(id ?? undefined))}
    />
  );
}
