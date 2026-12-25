import { useState } from "react";

import { X } from "@cot/chat/components/icons";
import {
  FEED_RSS_COUNT,
  FEED_RSS_LENGTH,
  rssName,
  type FeedPatch,
  type FeedStatus
} from "@cot/shared";

/** The RSS feeds the user subscribed to. Mirrors `FeedRssView.swift`. */
export function FeedRss({
  status: { rss },
  onUpdate,
  trySave
}: {
  status: FeedStatus;
  onUpdate: (patch: FeedPatch) => void;
  /** Resolves to what went wrong, or null. */
  trySave: (patch: FeedPatch) => Promise<string | null>;
}) {
  const [address, setAddress] = useState("");
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const full = rss.length >= FEED_RSS_COUNT;

  const add = async () => {
    setAdding(true);
    // A wrong address stays, to be put right.
    const failure = await trySave({ rss: [...rss, address] });
    setProblem(failure);
    if (!failure) setAddress("");
    setAdding(false);
  };

  return (
    <>
      <h3>RSS feeds</h3>
      {rss.length > 0 && (
        <ul className="feed-chips" aria-label="RSS feeds">
          {rss.map((url) => (
            <li key={url} className="feed-chip on">
              <span>{rssName(url)}</span>
              <button
                type="button"
                aria-label={`Remove ${rssName(url)}`}
                onClick={() => onUpdate({ rss: rss.filter((r) => r !== url) })}
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="inline-form two"
        onSubmit={(e) => {
          e.preventDefault();
          if (address.trim() && !adding) void add();
        }}
      >
        <input
          aria-label="Website or RSS address"
          placeholder={
            full
              ? `${FEED_RSS_COUNT} feeds is the most`
              : "Website or RSS address"
          }
          inputMode="url"
          autoCapitalize="none"
          maxLength={FEED_RSS_LENGTH}
          disabled={full}
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
        <button
          className="primary-btn"
          type="submit"
          disabled={full || adding || !address.trim()}
        >
          Add
        </button>
      </form>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </>
  );
}
