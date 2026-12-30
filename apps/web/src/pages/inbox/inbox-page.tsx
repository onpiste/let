import { useAgent } from "agents/react";
import { useCallback, useEffect, useState } from "react";

import { MainTabs, type MainTab } from "@cot/chat/chat/main-tabs";
import { ChevronLeft } from "@cot/chat/components/icons";
import { api } from "@cot/chat/lib/assistant-rpc";
import { errorText } from "@cot/chat/lib/errors";
import { parseEvent, unreadOf } from "@cot/chat/lib/inbox";
import { useTabCounts } from "@cot/chat/lib/tab-counts";
import {
  ASSISTANT,
  INBOX_PAGE_SIZE,
  type EmailDetail,
  type EmailSummary
} from "@cot/shared";

import { EmailRow } from "./email-row";
import { EmailView } from "./email-view";

/**
 * The Mail tab, the assistant's mailbox: the inbox or the archive, newest first, and one
 * email at a time (`emailId`, from the URL). New mail and changes made on
 * another device refresh the list. Mirrors InboxView.swift.
 */
export function InboxPage({
  emailId,
  onOpen,
  onTab
}: {
  emailId: number | null;
  /** Opens an email, or the list for null (pushes the URL). */
  onOpen: (id: number | null) => void;
  onTab: (tab: MainTab) => void;
}) {
  const [archived, setArchived] = useState(false);
  const [emails, setEmails] = useState<EmailSummary[] | null>(null);
  const [more, setMore] = useState(false);
  const { counts, onEvent, load: loadCounts } = useTabCounts();
  const [email, setEmail] = useState<EmailDetail | null>(null);
  // The email whose images from the web the owner asked to see.
  const [imagesFor, setImagesFor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    onOpen: useCallback(() => setEpoch((n) => n + 1), []),
    // New mail or a change elsewhere: reload what is shown.
    onMessage: useCallback(
      (message: MessageEvent) => {
        const event = parseEvent(message.data);
        onEvent(event);
        if (unreadOf(event) !== null) setEpoch((n) => n + 1);
      },
      [onEvent]
    )
  });

  const fail = (e: unknown) => setError(errorText(e));
  // The email last loaded, while it is still the one the URL asks for.
  const shown = email?.id === emailId ? email : null;

  useEffect(() => {
    if (epoch === 0) return;
    api(agent)
      .listInbox(archived, 0)
      .then((page) => {
        setEmails(page.emails);
        setMore(page.more);
      })
      .catch(fail);
  }, [agent, epoch, archived]);

  useEffect(() => {
    if (epoch > 0) loadCounts(api(agent));
  }, [agent, epoch, loadCounts]);

  useEffect(() => {
    if (epoch === 0 || emailId === null) return;
    api(agent)
      .openEmail(emailId, imagesFor === emailId)
      .then((found) => {
        if (found) setEmail(found);
        else setError("That email is no longer in the inbox.");
      })
      .catch(fail);
    // Reopening on every reconnect is what keeps it current; epoch says so.
  }, [agent, epoch, emailId, imagesFor]);

  const loadMore = () =>
    void api(agent)
      .listInbox(archived, emails?.length ?? 0)
      .then((page) => {
        setEmails([...(emails ?? []), ...page.emails]);
        setMore(page.more);
      })
      .catch(fail);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      setError(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const ask = (id: number) =>
    run(async () => {
      await api(agent).askAboutEmail(id);
      // "Ask Cot" started a chat: show it.
      onTab("chat");
    });

  const archive = (detail: EmailDetail) =>
    run(async () => {
      await api(agent).archiveEmail(detail.id, !detail.archived);
      onOpen(null);
    });

  // The `inbox` event that follows reloads the list.
  const readAll = () => run(() => api(agent).markAllEmailsRead());

  return (
    <div className="app">
      <header className="topbar">
        {emailId === null ? (
          <span className="font-semibold tracking-tight">Mail</span>
        ) : (
          <button
            type="button"
            className="back-btn"
            onClick={() => onOpen(null)}
          >
            <ChevronLeft /> Mail
          </button>
        )}
      </header>
      <main className="scroll">
        <div className="column settings">
          {error && <p className="error">{error}</p>}
          {emailId !== null ? (
            shown ? (
              <EmailView
                email={shown}
                busy={busy}
                onShowImages={() => setImagesFor(shown.id)}
                onAsk={() => void ask(shown.id)}
                onArchive={() => void archive(shown)}
              />
            ) : (
              !error && <p className="muted">Loading…</p>
            )
          ) : (
            <>
              <div className="inbox-bar">
                <div className="segmented" role="tablist">
                  {[false, true].map((tab) => (
                    <button
                      key={String(tab)}
                      type="button"
                      role="tab"
                      aria-selected={archived === tab}
                      className={archived === tab ? "on" : ""}
                      onClick={() => setArchived(tab)}
                    >
                      {tab ? "Archived" : "Inbox"}
                    </button>
                  ))}
                </div>
                {!archived && counts.unread > 0 && (
                  <button
                    type="button"
                    className="link-btn"
                    disabled={busy}
                    onClick={() => void readAll()}
                  >
                    Mark all read
                  </button>
                )}
              </div>
              {!emails && !error && <p className="muted">Loading…</p>}
              {emails?.length === 0 && (
                <p className="muted">
                  {archived
                    ? "Nothing archived."
                    : "No mail yet. Your address is on the settings page."}
                </p>
              )}
              {emails && emails.length > 0 && (
                <div className="card email-list">
                  {emails.map((summary) => (
                    <EmailRow
                      key={summary.id}
                      email={summary}
                      onOpen={() => onOpen(summary.id)}
                    />
                  ))}
                </div>
              )}
              {more && (
                <button
                  type="button"
                  className="link-btn load-more"
                  onClick={loadMore}
                >
                  Older mail ({INBOX_PAGE_SIZE} more)
                </button>
              )}
            </>
          )}
        </div>
      </main>
      <MainTabs page="inbox" counts={counts} onTab={onTab} />
    </div>
  );
}
