import { useCallback, useEffect, useState } from "react";

import { ChatPage } from "@cot/chat/chat/chat-page";
import {
  chatTargetFromPath,
  emailIdFromPath,
  FEED_PATH,
  inboxPath,
  settingsPath,
  settingsSectionFromHash,
  type SettingsSection,
  type User
} from "@cot/shared";

import {
  fetchCurrentUser,
  pageUser,
  signOut as requestSignOut
} from "./lib/auth";
import { FeedPage } from "./pages/feed/feed-page";
import { InboxPage } from "./pages/inbox/inbox-page";
import { SettingsPage } from "./pages/settings/settings-page";
import { SignInPage } from "./pages/sign-in-page";
import { TasksPage } from "./pages/tasks/tasks-page";

// ── Routing ───────────────────────────────────────────────────────────
// A few pages, so a router library isn't worth it: the path picks the page
// and history.pushState keeps the back button working. `/inbox/12` opens
// one email; push alerts for new mail link there (sw.js), and those for a
// task's result or a research report to `/chats/<id>/<message>`.

type Page = "chat" | "settings" | "tasks" | "inbox" | "feed";

function currentPage(): Page {
  const path = location.pathname;
  if (path === "/settings") return "settings";
  if (path === "/tasks") return "tasks";
  if (path === FEED_PATH) return "feed";
  if (path === inboxPath() || emailIdFromPath(path) !== null) return "inbox";
  return "chat";
}

/** Session state and page switching; each page owns its own agent socket. */
export default function App() {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState<User | null | undefined>(pageUser);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(currentPage);
  const [emailId, setEmailId] = useState(() =>
    emailIdFromPath(location.pathname)
  );
  const [section, setSection] = useState(() =>
    settingsSectionFromHash(location.hash)
  );
  // The chat a notification opened, read once; the address then goes back
  // to `/` so switching chats doesn't leave a stale one there.
  const [openAt] = useState(() => {
    const target = chatTargetFromPath(location.pathname);
    if (target) history.replaceState(null, "", "/");
    return target;
  });
  // Text to put in the chat box, e.g. from the Tasks page's Edit button.
  const [draft, setDraft] = useState("");

  useEffect(() => {
    const onPop = () => {
      setPage(currentPage());
      setEmailId(emailIdFromPath(location.pathname));
      setSection(settingsSectionFromHash(location.hash));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (to: Page) => {
    history.pushState(null, "", to === "chat" ? "/" : `/${to}`);
    setPage(to);
    setEmailId(null);
  };

  /** The inbox with one email open, or the list for null. */
  const openEmail = (id: number | null) => {
    history.pushState(null, "", inboxPath(id ?? undefined));
    setPage("inbox");
    setEmailId(id);
  };

  /** The settings page, or one section of it on its own. */
  const openSettings = (only?: SettingsSection) => {
    history.pushState(null, "", settingsPath(only));
    setPage("settings");
    setSection(only ?? null);
  };

  const refresh = useCallback(() => {
    fetchCurrentUser()
      .then((u) => {
        setUser(u);
        setError(null);
      })
      .catch((e: unknown) => setError(String(e)));
  }, []);

  // The page usually says who is signed in; only ask when it doesn't.
  const unknown = user === undefined;
  useEffect(() => {
    if (unknown) refresh();
  }, [unknown, refresh]);

  const signOut = async () => {
    await requestSignOut();
    setUser(null);
  };

  // A failed re-check (e.g. offline) keeps a signed-in user in, as on iOS.
  if (error && !user) return <SignInPage message={error} />;
  if (user === undefined) return <div className="app" />;
  if (user === null) return <SignInPage />;
  if (page === "settings") {
    return (
      <SettingsPage
        user={user}
        section={section}
        onBack={() => navigate("chat")}
        onSignOut={() => void signOut()}
      />
    );
  }
  if (page === "inbox") {
    return (
      <InboxPage
        emailId={emailId}
        onOpen={openEmail}
        onBack={() => navigate("chat")}
        onChat={() => navigate("chat")}
      />
    );
  }
  if (page === "feed") return <FeedPage onChat={() => navigate("chat")} />;
  if (page === "tasks") {
    return (
      <TasksPage
        onBack={() => navigate("chat")}
        onEditInChat={(text) => {
          setDraft(text);
          navigate("chat");
        }}
      />
    );
  }
  return (
    <ChatPage
      user={user}
      draft={draft}
      openAt={openAt}
      onAuthCheck={refresh}
      onOpenSettings={openSettings}
      onOpenTasks={() => navigate("tasks")}
      onOpenEmail={openEmail}
      onOpenFeed={() => navigate("feed")}
    />
  );
}
