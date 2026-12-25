import { useEffect, useRef, useState } from "react";

import { MainTabs } from "@cot/chat/chat/main-tabs";
import { Retry, Sliders } from "@cot/chat/components/icons";
import { feedLabels, type FeedStatus } from "@cot/shared";

import { timeAgo } from "../../lib/time-ago";
import { FeedCard } from "./feed-card";
import { FeedTopics } from "./feed-topics";
import { useFeed } from "./use-feed";

/** What the line above the stories says. */
function statusText({ refreshing, problem, refreshedAt }: FeedStatus) {
  if (refreshing) return "Looking for new stories…";
  if (problem) return problem;
  return refreshedAt ? `Updated ${timeAgo(refreshedAt)}` : "";
}

/**
 * The Feed tab: stories the assistant found on the topics the user follows,
 * newest finds first. The topics open from the top bar, and by themselves
 * while there are none. Mirrors FeedView.swift.
 */
export function FeedPage({ onChat }: { onChat: () => void }) {
  const feed = useFeed();
  const { status, items, error } = feed;
  const [topicsOpen, setTopicsOpen] = useState(false);
  const following = status !== null && feedLabels(status).length > 0;

  return (
    <div className="app">
      <header className="topbar">
        <button
          type="button"
          className="icon-btn"
          aria-label="Refresh"
          title="Refresh"
          disabled={!following || status.refreshing}
          onClick={feed.refresh}
        >
          <Retry />
        </button>
        <MainTabs page="feed" unseen={0} onSwitch={onChat} />
        <button
          type="button"
          className="icon-btn"
          aria-label="Topics"
          title="Topics"
          aria-expanded={topicsOpen}
          onClick={() => setTopicsOpen(!topicsOpen)}
        >
          <Sliders />
        </button>
      </header>
      <main className="scroll">
        <div className="column settings">
          {error && <p className="error">{error}</p>}
          {!status && !error && <p className="muted">Loading…</p>}
          {status && (topicsOpen || !following) && (
            <FeedTopics
              status={status}
              suggest={feed.suggest}
              onUpdate={feed.update}
              trySave={feed.trySave}
            />
          )}
          {following && (
            <output className="muted small feed-status">
              {statusText(status)}
              {!status.refreshing &&
                status.skipped.map((why) => (
                  <span key={why}>Not read: {why}</span>
                ))}
            </output>
          )}
          {following && items?.length === 0 && !status.refreshing && (
            <p className="muted">
              Nothing new yet. Cot keeps looking; broader topics find more.
            </p>
          )}
          {items?.map((item) => (
            <FeedCard
              key={item.id}
              item={item}
              onRate={(rating) => feed.rate(item.id, rating)}
              onAsk={() => feed.ask(item.id, onChat)}
            />
          ))}
          {feed.hasMore && <FeedEnd onMore={feed.more} />}
        </div>
      </main>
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
