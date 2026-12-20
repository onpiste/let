import { useAgentChat } from "@cloudflare/think/react";
import { useAgent } from "agents/react";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useState } from "react";

import {
  ASK_USER_TOOL,
  ASSISTANT,
  chatSocketPath,
  type ChatSummary,
  type PublicSettings,
  type ReplyQuote,
  type ResearchJob,
  type User
} from "@cot/shared";

import { ArrowDown } from "../components/icons";
import { shrinkPhoto } from "../lib/attachments";
import { loadChatCache, saveChatCache } from "../lib/chat-cache";
import { socketOptions } from "../lib/connection";
import { devLog } from "../lib/dev-log";
import { loadDraft, saveDraft } from "../lib/drafts";
import { errorText } from "../lib/errors";
import type { ChatHost, OutgoingMessage, SlashCommand } from "../lib/host";
import { fetchInitialMessages } from "../lib/initial-messages";
import { parseSlash } from "../lib/slash";
import { Composer } from "./composer";
import { EmptyState } from "./empty-state";
import { FindBar } from "./find-bar";
import { MessageList } from "./message-list";
import { hasVisibleContent } from "./message-text";
import type { Notice } from "./notice-toast";
import { QueuedList } from "./queued-list";
import { ReplyError } from "./reply-error";
import { ResearchList } from "./research-list";
import { useAttachments } from "./use-attachments";
import { useFind } from "./use-find";
import { useFollowScroll } from "./use-follow-scroll";
import { useMessageJump, type MessageJump } from "./use-message-jump";
import { useMessageOps } from "./use-message-ops";
import { useReconnectOnResume } from "./use-reconnect";
import { useSendQueue } from "./use-send-queue";

/**
 * One conversation: its own socket to that chat's agent, its messages and
 * composer. The page mounts it with `key={chatId}`, so switching chats
 * closes this socket while the server keeps answering in the background;
 * opening the chat again resumes the stream. Mirrors ChatStore.swift.
 */
export function ChatPane({
  user,
  chatId,
  draft,
  host,
  settings,
  recent,
  onOpenChat,
  findRequest,
  jumpTo,
  research,
  toolLabels,
  onNotice,
  onFirstSend,
  onMissing
}: {
  user: User;
  chatId: string;
  /** Text to start the message box with; else the chat's saved draft. */
  draft: string;
  host?: ChatHost;
  /** For the model picker; null until loaded. */
  settings: PublicSettings | null;
  /** The chat the empty state offers to continue. */
  recent: ChatSummary | null;
  onOpenChat: (id: string) => void;
  /** Each new object opens the find bar, with `query` in it. */
  findRequest: { query: string } | null;
  /** A message to scroll to once loaded (a notification's or its toast's). */
  jumpTo: MessageJump;
  research: ResearchJob[];
  toolLabels: Record<string, string>;
  onNotice: (notice: Notice) => void;
  /** The user sent something (a good moment to ask for notifications). */
  onFirstSend: () => void;
  /** The server doesn't know this chat (deleted elsewhere). */
  onMissing: () => void;
}) {
  const [input, setInput] = useState(() => draft || loadDraft(user.id, chatId));
  useEffect(() => saveDraft(user.id, chatId, input), [user.id, chatId, input]);
  const { attachments, setAttachments, attach, dragging } =
    useAttachments(onNotice);
  /** The message the next one replies to, quoted above the composer. */
  const [replyTo, setReplyTo] = useState<ReplyQuote | null>(null);

  // Read once: the page remounts this pane for every chat.
  const [held] = useState(() => {
    const cached = loadChatCache(user.id);
    return cached?.chatId === chatId ? cached.messages : null;
  });

  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    path: chatSocketPath(chatId),
    connectionTimeout: 10_000,
    maxReconnectionDelay: 3_000,
    ...socketOptions()
  });
  useReconnectOnResume(agent);

  // A 4xx close (the chat was deleted) is final; open another one.
  const missing = agent.connectionError !== null;
  useEffect(() => {
    if (!missing) return;
    devLog.warn("socket", "Chat socket refused", { chatId });
    onMissing();
  }, [missing, onMissing, chatId]);

  const {
    messages,
    sendMessage,
    setMessages,
    regenerate,
    stop,
    status,
    error,
    clearError,
    addToolApprovalResponse,
    addToolOutput
  } = useAgentChat({
    agent,
    experimental_throttle: 50,
    onFinish: () => messageOps.settled(),
    onError: () => messageOps.restoreAfterError(),
    // A chat already held here (the cached one, or a new one, cached empty)
    // shows at once with no loader: even an instant promise suspends and
    // flashes the spinner. The socket sends the real list on connect.
    messages: held ?? undefined,
    // Otherwise fetch it like the SDK does.
    getInitialMessages: held ? null : fetchInitialMessages
  });

  const { ref: scrollRef, away, onScroll, follow } = useFollowScroll(messages);
  useMessageJump(messages, jumpTo);
  const messageOps = useMessageOps({
    agent,
    messages,
    setMessages,
    regenerate,
    settings,
    streaming: status === "streaming" || status === "submitted",
    follow,
    // Replying to the message already quoted takes the quote back.
    onReply: (quote) =>
      setReplyTo((current) => (current?.id === quote.id ? null : quote)),
    onApproval: (id, approved) =>
      void addToolApprovalResponse({ id, approved }),
    onAnswer: (toolCallId, output) =>
      addToolOutput({ toolCallId, toolName: ASK_USER_TOOL, output }),
    onNotice
  });
  const { busy } = messageOps;

  // Not mid-stream: that would write the whole chat on every chunk.
  useEffect(() => {
    if (!busy) saveChatCache(user.id, chatId, messages);
  }, [busy, messages, user.id, chatId]);
  const last = messages[messages.length - 1];
  // Until the reply shows something: it opens as an empty message long
  // before the model's first token arrives.
  const waiting =
    busy && (!last || last.role === "user" || !hasVisibleContent(last));
  const submit = useCallback(
    (
      parts: UIMessage["parts"],
      quote: ReplyQuote | null,
      extra?: Record<string, unknown>
    ) =>
      void sendMessage({
        role: "user",
        parts,
        metadata: {
          ...extra,
          createdAt: Date.now(),
          ...(quote && { replyTo: quote })
        }
      }),
    [sendMessage]
  );
  const queued = useSendQueue(busy, submit);
  const find = useFind(messages, findRequest?.query ?? null);
  const { show: showFind, setQuery: setFindQuery } = find;
  useEffect(() => {
    if (!findRequest) return;
    showFind();
    setFindQuery(findRequest.query);
  }, [findRequest, showFind, setFindQuery]);

  const dispatch = (out: OutgoingMessage, quote: ReplyQuote | null) => {
    follow();
    if (busy) queued.enqueue(out.parts, quote, out.metadata);
    else submit(out.parts, quote, out.metadata);
  };

  /** A host shortcut runs instead of being sent; attachments stay. */
  const runCommand = (command: SlashCommand, text: string) => {
    setInput("");
    follow();
    command.run(text);
  };

  const send = (text = input) => {
    const t = text.trim();
    if (!t && attachments.length === 0) return;
    const typed = host?.commands ? parseSlash(t, host.commands) : null;
    if (typed) {
      runCommand(typed.command, typed.input);
      return;
    }
    onFirstSend();
    const parts: UIMessage["parts"] = attachments.map((a) => a.part);
    if (t) parts.push({ type: "text", text: t });
    const quote = replyTo;
    setInput("");
    setAttachments([]);
    setReplyTo(null);
    const prepare = host?.prepareSend;
    if (!prepare) {
      dispatch({ parts }, quote);
      return;
    }
    // The host may attach the open page first; on failure the text is
    // put back so nothing the user wrote is lost.
    prepare({ parts })
      .then((out) => dispatch(out, quote))
      .catch((e: unknown) => {
        setInput(t);
        onNotice({ icon: "⚠️", title: "Can't send", text: errorText(e) });
      });
  };

  // The host's message (summary, snippet, auto-summary) goes out once, when
  // it's set; it leaves the draft alone.
  const outgoing = host?.outgoing;
  useEffect(() => {
    if (!outgoing) return;
    dispatch(outgoing, null);
    host?.onOutgoingSent?.(chatId);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- dispatch changes every render; only a new message should fire it
  }, [outgoing]);

  return (
    <>
      {find.open && (
        <div className="chat-bar">
          <FindBar
            query={find.query}
            position={find.position}
            count={find.count}
            onQuery={find.setQuery}
            onStep={find.step}
            onClose={find.close}
          />
        </div>
      )}
      <main className="scroll" ref={scrollRef} onScroll={onScroll}>
        <div className="column">
          {messages.length === 0 ? (
            <EmptyState
              user={user}
              name={settings?.assistantName ?? "Cot"}
              avatar={settings?.assistantAvatar ?? ""}
              recent={recent}
              onSuggestion={send}
              onContinue={onOpenChat}
            />
          ) : (
            <MessageList
              messages={messages}
              busy={busy}
              waiting={waiting}
              editingId={messageOps.editingId}
              foundId={find.current}
              versions={messageOps.versions}
              toolLabels={toolLabels}
              artifactFrame={host?.artifactFrame}
              ops={messageOps.ops}
            />
          )}
          {error && !busy && (
            <ReplyError
              text={errorText(error)}
              onRetry={() => {
                clearError();
                messageOps.retry();
              }}
              onDismiss={clearError}
            />
          )}
          <div className="h-4" />
        </div>
        {away && (
          <div className="to-bottom">
            <button
              className="to-bottom-btn"
              onClick={follow}
              aria-label="Scroll to latest"
            >
              <ArrowDown size={18} />
            </button>
          </div>
        )}
      </main>
      {dragging && (
        <div className="drop-zone" aria-hidden="true">
          Drop files to attach
        </div>
      )}

      <ResearchList jobs={research} />
      <QueuedList queue={queued.queue} onRemove={queued.remove} />
      {host?.accessory}
      <Composer
        value={input}
        busy={busy}
        attachments={attachments}
        replyTo={replyTo}
        commands={host?.commands}
        placeholder={host?.placeholder}
        onChange={setInput}
        onAttach={(files) => void attach(files)}
        onPhoto={(file) => void attach([file], shrinkPhoto)}
        onError={(text) => onNotice({ icon: "⚠️", title: "Voice input", text })}
        onRemoveAttachment={(i) =>
          setAttachments(attachments.filter((_, j) => j !== i))
        }
        onCancelReply={() => setReplyTo(null)}
        onSend={() => send()}
        onCommand={(command) => runCommand(command, "")}
        onStop={() => void stop()}
        onEditLast={messageOps.editLast}
      />
    </>
  );
}
