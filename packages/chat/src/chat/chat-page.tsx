import type { MCPServersState } from "agents";
import { useAgent } from "agents/react";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

import {
  ASSISTANT,
  chatTargetFromPath,
  type ChatTarget,
  type PublicSettings,
  type ServerEvent,
  type User
} from "@cot/shared";

import { api } from "../lib/assistant-rpc";
import { loadChatCache, saveChatCache } from "../lib/chat-cache";
import { socketOptions } from "../lib/connection";
import { devLog } from "../lib/dev-log";
import { errorText } from "../lib/errors";
import type { ChatHost } from "../lib/host";
import { notify, requestNotificationPermission } from "../lib/notifications";
import { setUpWebPush } from "../lib/web-push";
import { ChatLoading } from "./chat-loading";
import { ChatPane } from "./chat-pane";
import { HistoryPanel } from "./history-panel";
import { NoticeToast, warning, type Notice } from "./notice-toast";
import { mcpToolLabels } from "./tool-chip";
import { TopBar } from "./topbar";
import { useBrowserStatus } from "./use-browser-status";
import { useChatJump } from "./use-chat-jump";
import { useHostChat } from "./use-host-chat";
import { useRecentChat } from "./use-recent-chat";
import { useReconnectOnResume } from "./use-reconnect";
import { useResearchJobs } from "./use-research-jobs";
import { useShortcuts } from "./use-shortcuts";
import { useUnreadEmails } from "./use-unread-emails";

export function ChatPage({
  user,
  draft,
  host,
  openAt,
  onSignOut,
  onAuthCheck,
  onOpenSettings,
  onOpenTasks,
  onOpenEmail
}: {
  user: User;
  /** Text to start the message box with. */
  draft: string;
  /** What the host page adds (the extension's page bar); see ChatHost. */
  host?: ChatHost;
  /** A chat (and message) to open instead of the last used: a tapped alert's. */
  openAt?: ChatTarget | null;
  /**
   * Shows a sign-out button in the top bar. The web app leaves it out and
   * signs out from Settings, as iOS does; the extension's side panel, whose
   * settings open in a tab, keeps it here.
   */
  onSignOut?: () => void;
  onAuthCheck: () => void;
  onOpenSettings: () => void;
  onOpenTasks: () => void;
  /** The inbox, with one email open or (null) the list. */
  onOpenEmail: (id: number | null) => void;
}) {
  const [connected, setConnected] = useState(false);
  // The open chat: the cached one at once, then the server's choice.
  const [chatId, setChatId] = useState(
    () => openAt?.chatId ?? loadChatCache(user.id)?.chatId ?? null
  );
  /** Closed, or open on the list or on its search box. */
  const [historyOpen, setHistoryOpen] = useState<false | "list" | "search">(
    false
  );
  /** Opens the open chat's find bar; a history search hands its words on. */
  const [findRequest, setFindRequest] = useState<{
    chatId: string | null;
    query: string;
  } | null>(null);
  const findInChat = () => setFindRequest({ chatId, query: "" });
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [toast, setToast] = useState<Notice | null>(null);
  // Every warning the user sees is also a log line, so a report like "it
  // said X" can be found later.
  useEffect(() => {
    if (toast?.kind === "warning") {
      devLog.warn("notice", toast.title, { text: toast.text });
    }
  }, [toast]);
  const [mcpLabels, setMcpLabels] = useState<Record<string, string>>({});
  const research = useResearchJobs();
  const { onEvent: onResearchEvent, load: loadResearch } = research;
  const emails = useUnreadEmails();
  const { onEvent: onEmailEvent, load: loadUnread } = emails;
  const browser = useBrowserStatus();
  const { onEvent: onBrowserEvent, load: loadBrowser } = browser;

  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    // A cold Durable Object can take longer than the default timeout to
    // accept the first socket; retry quickly instead of backing off.
    connectionTimeout: 10_000,
    maxReconnectionDelay: 3_000,
    ...socketOptions(),
    onOpen: useCallback(() => {
      devLog.info("socket", "Assistant socket open");
      setConnected(true);
    }, []),
    onMcpUpdate: useCallback(
      (state: MCPServersState) => setMcpLabels(mcpToolLabels(state)),
      []
    ),
    onClose: useCallback(
      (event: CloseEvent) => {
        devLog.info("socket", "Assistant socket closed", {
          code: event.code,
          reason: event.reason
        });
        setConnected(false);
        // A closed socket may mean the session expired.
        onAuthCheck();
      },
      [onAuthCheck]
    ),
    onMessage: useCallback(
      (message: MessageEvent) => {
        try {
          const data = JSON.parse(String(message.data)) as Partial<ServerEvent>;
          onResearchEvent(data);
          onEmailEvent(data);
          onBrowserEvent(data);
          // Clicking a task's or a research run's toast opens its message.
          const chat =
            "path" in data && typeof data.path === "string"
              ? (chatTargetFromPath(data.path) ?? undefined)
              : undefined;
          if (data.type === "reminder" && data.description) {
            setToast({
              kind: "reminder",
              title: "Reminder",
              text: data.description,
              chat
            });
            notify("Cot reminder", data.description);
          }
          if (data.type === "research" && data.topic) {
            const title = data.ok ? "Research ready" : "Research failed";
            setToast({ kind: "research", title, text: data.topic, chat });
            notify(`Cot: ${title.toLowerCase()}`, data.topic);
          }
          // Spam the assistant sorted out stays in the inbox without a toast.
          if (
            data.type === "email" &&
            data.subject &&
            data.category !== "ignore"
          ) {
            const from = data.from ?? "Someone";
            const sender =
              data.trusted === false ? `${from} (unknown sender)` : from;
            const text = `${sender}: ${data.summary ?? data.subject}`;
            const action = data.category === "action";
            setToast({
              kind: action ? "warning" : "email",
              title: action ? "Email needs action" : "New email",
              text,
              emailId: typeof data.id === "number" ? data.id : undefined
            });
            notify(action ? "Cot: email needs action" : "Cot: new email", text);
          }
        } catch {
          // Not JSON — ignore.
        }
      },
      [onResearchEvent, onEmailEvent, onBrowserEvent]
    )
  });

  useReconnectOnResume(agent);

  const setUpPush = useCallback(() => {
    setUpWebPush(api(agent)).catch((error: unknown) =>
      console.warn(`Web Push setup failed: ${String(error)}`)
    );
  }, [agent]);

  // Every connection re-registers this browser, like the iOS app does.
  useEffect(() => {
    if (!connected) return;
    setUpPush();
    loadResearch(api(agent));
    loadUnread(api(agent));
    loadBrowser(api(agent));
    api(agent)
      .getSettings()
      .then(setSettings)
      .catch((e: unknown) =>
        devLog.warn("chat", "Loading settings failed", { error: String(e) })
      );
  }, [connected, setUpPush, loadResearch, loadUnread, loadBrowser, agent]);

  const { jump, openMessage, markInUse } = useChatJump(
    agent,
    openAt,
    setChatId
  );

  // On the first connection, open the main chat (or one used a moment ago
  // on any device), or mark the one a notification opened as the chat in use.
  const askedCurrent = useRef(false);
  const openCurrent = useCallback(() => {
    api(agent)
      .currentChat()
      .then(setChatId)
      .catch((e: unknown) =>
        setToast(warning("Can't open chat", errorText(e)))
      );
  }, [agent]);
  useEffect(() => {
    if (!connected || askedCurrent.current) return;
    askedCurrent.current = true;
    // A chat that is gone refuses its socket, and the pane opens another.
    if (openAt) markInUse(openAt.chatId);
    else openCurrent();
  }, [connected, openCurrent, openAt, markInUse]);

  // A new chat is known to be empty: cache it so its pane opens at once
  // rather than loading messages it doesn't have.
  const openNewChat = useCallback(
    (id: string) => {
      saveChatCache(user.id, id, []);
      setChatId(id);
    },
    [user.id]
  );
  const startNewChat = () =>
    void api(agent)
      .newChat()
      .then(openNewChat)
      .catch((e: unknown) =>
        setToast(warning("Can't start a new chat", errorText(e)))
      );

  /** A chat from the history; from a search, its words are found in it. */
  const openChat = (id: string, query?: string) => {
    setChatId(id);
    setFindRequest(query ? { chatId: id, query } : null);
  };

  /** A toast's click: its email, or the message it is about. */
  const toastAction = (notice: Notice) => {
    const { emailId, chat } = notice;
    if (emailId !== undefined) return () => onOpenEmail(emailId);
    if (!chat) return undefined;
    return () => {
      setToast(null);
      openMessage(chat);
    };
  };

  useShortcuts({
    newChat: startNewChat,
    searchChats: () => setHistoryOpen("search"),
    findInChat
  });

  const { recent, mainId } = useRecentChat(agent, connected, chatId);
  const dismissToast = useCallback(() => setToast(null), []);
  const paneHost = useHostChat(agent, host, setChatId, openNewChat, setToast);
  const askForNotifications = useCallback(
    () => requestNotificationPermission(setUpPush),
    [setUpPush]
  );

  return (
    <div className="app">
      <TopBar
        connected={connected}
        browser={browser.browser}
        unread={emails.unread}
        signOutLabel={`Sign out ${user.email}`}
        onHistory={() => setHistoryOpen(historyOpen ? false : "list")}
        onMain={
          mainId && chatId !== mainId
            ? () => {
                openChat(mainId);
                markInUse(mainId);
              }
            : undefined
        }
        onNewChat={startNewChat}
        onInbox={() => onOpenEmail(null)}
        onSignOut={onSignOut}
      />

      {historyOpen && (
        <HistoryPanel
          agent={agent}
          currentId={chatId}
          startSearching={historyOpen === "search"}
          onOpen={openChat}
          onTasks={onOpenTasks}
          onSettings={onOpenSettings}
          onClose={() => setHistoryOpen(false)}
        />
      )}

      {chatId ? (
        // A chat not shown before loads its messages first: spin meanwhile
        // rather than show a blank page (ChatView.swift does the same).
        <Suspense key={chatId} fallback={<ChatLoading />}>
          <ChatPane
            user={user}
            chatId={chatId}
            draft={draft}
            host={paneHost}
            settings={settings}
            recent={recent}
            mainId={mainId}
            onOpenChat={openChat}
            // Only for the chat it was asked in.
            findRequest={findRequest?.chatId === chatId ? findRequest : null}
            jumpTo={jump?.chatId === chatId ? jump : null}
            research={research.jobs}
            toolLabels={mcpLabels}
            onNotice={setToast}
            onFirstSend={askForNotifications}
            onMissing={openCurrent}
          />
        </Suspense>
      ) : (
        <ChatLoading />
      )}

      {toast && (
        <NoticeToast
          notice={toast}
          onDismiss={dismissToast}
          onOpen={toastAction(toast)}
        />
      )}
    </div>
  );
}
