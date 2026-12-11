import { useChatSearch } from "@cot/chat/chat/use-chat-search";
import { api, type AgentHandle } from "@cot/chat/lib/assistant-rpc";
import { errorText } from "@cot/chat/lib/errors";

/**
 * Chats archived from the history drawer, as in ChatGPT's Archived chats:
 * open one to read it, unarchive it back into the history, or delete it.
 * Mounted once the socket is open. Mirrors `ArchivedChatsView.swift`.
 */
export function ArchivedSettings({
  agent,
  onOpenChat
}: {
  agent: AgentHandle;
  /** Shows the chat page, which opens the chat in use. */
  onOpenChat: () => void;
}) {
  const { chats, setChats, error, setError, hasMore, more } = useChatSearch(
    agent,
    "",
    true
  );

  const run = async (id: string, action: () => Promise<unknown>) => {
    try {
      await action();
      setChats((old) => old?.filter((c) => c.id !== id) ?? null);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  // Makes it the chat in use, which the chat page opens.
  const open = async (id: string) => {
    try {
      await api(agent).openChat(id);
      onOpenChat();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <section className="card">
      <h2>Archived chats</h2>
      <p className="muted">
        Archive a chat from its menu in the history. It leaves the list and
        search but keeps its messages.
      </p>
      {error && <p className="error">{error}</p>}
      {!chats && !error && <p className="muted">Loading…</p>}
      {chats?.length === 0 && <p className="muted">Nothing archived.</p>}
      {chats && chats.length > 0 && (
        <ul className="list">
          {chats.map((chat) => (
            <li key={chat.id}>
              <button
                type="button"
                className="archived-open"
                onClick={() => void open(chat.id)}
              >
                <div className="font-medium">{chat.title}</div>
                <div className="muted small">
                  {new Date(chat.updatedAt).toLocaleDateString()}
                </div>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    void run(chat.id, () =>
                      api(agent).archiveChat(chat.id, false)
                    )
                  }
                >
                  Unarchive
                </button>
                <button
                  type="button"
                  className="link-btn danger"
                  onClick={() => {
                    if (confirm("Delete this conversation?")) {
                      void run(chat.id, () => api(agent).deleteChat(chat.id));
                    }
                  }}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {hasMore && (
        <button type="button" className="link-btn load-more" onClick={more}>
          Show more
        </button>
      )}
    </section>
  );
}
