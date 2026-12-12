import { useAgentChat } from "@cloudflare/think/react";
import { useAgent } from "agents/react";
import type { UIMessage } from "ai";
import { useCallback, useEffect, useRef, useState } from "react";

import {
  ASSISTANT,
  chatSocketPath,
  type ReplyQuote,
  type ResearchJob,
  type User
} from "@cot/shared";

import { ArrowDown } from "../components/icons";
import { chatApi } from "../lib/assistant-rpc";
import {
  checkTotalSize,
  readAttachment,
  shrinkPhoto,
  type Attachment
} from "../lib/attachments";
import { loadChatCache, saveChatCache } from "../lib/chat-cache";
import { cotFetch, socketOptions } from "../lib/connection";
import { devLog } from "../lib/dev-log";
import { errorText } from "../lib/errors";
import type { ChatHost, OutgoingMessage, SlashCommand } from "../lib/host";
import { parseSlash } from "../lib/slash";
import { ArchivedBar } from "./archived-bar";
import { Composer } from "./composer";
import { EmptyState } from "./empty-state";
import { MessageList } from "./message-list";
import { hasVisibleContent } from "./message-text";
import type { Notice } from "./notice-toast";
import { QueuedList } from "./queued-list";
import { ResearchList } from "./research-list";
import { useArchived } from "./use-archived";
import { useFollowScroll } from "./use-follow-scroll";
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
  research,
  toolLabels,
  onNotice,
  onFirstSend,
  onMissing
}: {
  user: User;
  chatId: string;
  /** Text to start the message box with. */
  draft: string;
  host?: ChatHost;
  research: ResearchJob[];
  toolLabels: Record<string, string>;
  onNotice: (notice: Notice) => void;
  /** The user sent something (a good moment to ask for notifications). */
  onFirstSend: () => void;
  /** The server doesn't know this chat (deleted elsewhere). */
  onMissing: () => void;
}) {
  const [input, setInput] = useState(draft);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  /** The message the next one replies to, quoted above the composer. */
  const [replyTo, setReplyTo] = useState<ReplyQuote | null>(null);
  // The transcript before a regenerate, to put the old reply back if the
  // request fails before a new one arrives.
  const beforeRegenerate = useRef<UIMessage[] | null>(null);

  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    path: chatSocketPath(chatId),
    connectionTimeout: 10_000,
    maxReconnectionDelay: 3_000,
    ...socketOptions()
  });
  useReconnectOnResume(agent);
  const { archived, unarchive } = useArchived(
    agent,
    useCallback(
      (text: string) =>
        onNotice({ icon: "⚠️", title: "Can't unarchive", text }),
      [onNotice]
    )
  );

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
    addToolApprovalResponse
  } = useAgentChat({
    agent,
    experimental_throttle: 50,
    onFinish: () => {
      beforeRegenerate.current = null;
    },
    onError: () => {
      const saved = beforeRegenerate.current;
      beforeRegenerate.current = null;
      if (saved) {
        setMessages((shown) =>
          shown[shown.length - 1]?.role === "user" ? saved : shown
        );
      }
    },
    // Show the cached chat at once; the socket sends the real list on
    // connect. Without a cache, fetch it like the SDK does.
    getInitialMessages: async ({ url }) => {
      const cached = loadChatCache(user.id);
      if (cached?.chatId === chatId) return cached.messages;
      if (!url) return [];
      // The socket URL may carry a ticket; the fetch authenticates itself.
      const base = url.split("?")[0] ?? url;
      const res = await cotFetch(`${base}/get-messages`).catch(() => null);
      // Trust boundary: the server's UIMessage list.
      return res?.ok ? ((await res.json()) as UIMessage[]) : [];
    }
  });
  const shown = useRef(messages);
  useEffect(() => {
    shown.current = messages;
  }, [messages]);

  // An edit counts as busy from its first request, so a message sent
  // meanwhile queues behind the edit's reply instead of racing it.
  const [editing, setEditing] = useState(false);
  const busy = editing || status === "streaming" || status === "submitted";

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

  const { ref: scrollRef, away, onScroll, follow } = useFollowScroll(messages);

  const attach = async (
    files: File[],
    prepare = (file: File): Promise<File> => Promise.resolve(file)
  ) => {
    try {
      const added = await Promise.all(
        files.map(async (f) => readAttachment(await prepare(f)))
      );
      const next = [...attachments, ...added];
      checkTotalSize(next);
      setAttachments(next);
    } catch (e) {
      onNotice({ icon: "⚠️", title: "Can't attach", text: errorText(e) });
    }
  };

  // Think keeps the old reply as a hidden branch; the chat shows the new one.
  const regenerateReply = () => {
    beforeRegenerate.current = messages;
    follow();
    regenerate().catch((e: unknown) =>
      onNotice({ icon: "⚠️", title: "Can't regenerate", text: errorText(e) })
    );
  };

  // The server swaps in the edited message (dropping what followed it),
  // then a regenerate request answers it like a normal send.
  const editMessage = async (id: string, text: string) => {
    if (busy) return;
    setEditing(true);
    try {
      // Trust boundary: the server's UIMessage.
      const edited = (await chatApi(agent).editMessage(id, text)) as UIMessage;
      // What's shown now, not when the edit began: the server's broadcast
      // (or another device's) may have replaced it while the call ran.
      const now = shown.current;
      const at = now.findIndex((m) => m.id === id || m.id === edited.id);
      // Like iOS: if it's gone from what's shown, leave the transcript alone.
      if (at < 0) return;
      setMessages([...now.slice(0, at), edited]);
      follow();
      await regenerate();
    } catch (e) {
      onNotice({ icon: "⚠️", title: "Can't edit", text: errorText(e) });
    } finally {
      setEditing(false);
    }
  };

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
      <main className="scroll" ref={scrollRef} onScroll={onScroll}>
        <div className="column">
          {messages.length === 0 ? (
            <EmptyState user={user} onSuggestion={send} />
          ) : (
            <MessageList
              messages={messages}
              busy={busy}
              waiting={waiting}
              toolLabels={toolLabels}
              onApproval={(id, approved) =>
                void addToolApprovalResponse({ id, approved })
              }
              onReply={setReplyTo}
              onEdit={(id, text) => void editMessage(id, text)}
              onRegenerate={regenerateReply}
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

      <ResearchList jobs={research} />
      <QueuedList queue={queued.queue} onRemove={queued.remove} />
      {host?.accessory}
      {archived ? (
        <ArchivedBar onUnarchive={unarchive} />
      ) : (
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
          onError={(text) =>
            onNotice({ icon: "⚠️", title: "Voice input", text })
          }
          onRemoveAttachment={(i) =>
            setAttachments(attachments.filter((_, j) => j !== i))
          }
          onCancelReply={() => setReplyTo(null)}
          onSend={() => send()}
          onCommand={(command) => runCommand(command, "")}
          onStop={() => void stop()}
        />
      )}
    </>
  );
}
