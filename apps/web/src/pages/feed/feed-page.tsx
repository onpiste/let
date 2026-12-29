import { useEffect, useRef } from "react";

import { MainTabs, type MainTab } from "@cot/chat/chat/main-tabs";
import { Retry } from "@cot/chat/components/icons";
import type { FeedStatus } from "@cot/shared";

import { timeAgo } from "../../lib/time-ago";
import { FeedCard } from "./feed-card";
import { useFeed } from "./use-feed";

/** What the line above the stories says. */
function statusText({ refreshing, problem, refreshedAt }: FeedStatus) {
  if (refreshing) return "Looking for new stories…";
  if (problem) return problem;
  return refreshedAt ? `Updated ${timeAgo(refreshedAt)}` : "";
}

/**
 * The Feed tab: stories the assistant went looking for, newest finds first.
 * It chooses the topics itself, so there is nothing to set up. Mirrors
 * FeedView.swift.
 */
export function FeedPage({ onTab }: { onTab: (tab: MainTab) => void }) {
  const feed = useFeed();
  const { status, items, error } = feed;

  return (
    <div className="app">
      <header className="topbar">
        <span className="font-semibold tracking-tight">Feed</span>
        <button
          type="button"
          className="icon-btn"
          aria-label="Refresh"
          title="Refresh"
          disabled={!status || status.refreshing}
          onClick={feed.refresh}
        >
          <Retry />
        </button>
      </header>
      <main className="scroll">
        <div className="column settings">
          {error && <p className="error">{error}</p>}
          {!status && !error && <p className="muted">Loading…</p>}
          {status && (
            <output className="muted small feed-status">
              {statusText(status)}
              {status.topics.length > 0 && (
                <span className="feed-topics">
                  <span>Exploring</span>
                  {status.topics.map((topic) => (
                    <span key={topic} className="pill">
                      {topic}
                    </span>
                  ))}
                </span>
              )}
              {!status.refreshing &&
                status.skipped.map((why) => (
                  <span key={why}>Not read: {why}</span>
                ))}
            </output>
          )}
          {status && items?.length === 0 && !status.refreshing && (
            <p className="muted">
              Nothing yet. Cot chooses what to explore from your chats and
              memories, and keeps looking. You can also tell it in a chat what
              to follow.
            </p>
          )}
          {items?.map((item) => (
            <FeedCard
              key={item.id}
              item={item}
              onRate={(rating) => feed.rate(item.id, rating)}
              onAsk={() => feed.ask(item.id, () => onTab("chat"))}
            />
          ))}
          {feed.hasMore && <FeedEnd onMore={feed.more} />}
        </div>
      </main>
      <MainTabs page="feed" counts={feed.counts} onTab={onTab} />
    </div>
  );
}

/** Loads the next page as the end of the list scrolls into view. */
function FeedEnd({ onMore }: { onMore: () => void }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onMore();
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [onMore]);
  return (
    <p ref={ref} className="muted">
      Loading…
    </p>
  );
}
