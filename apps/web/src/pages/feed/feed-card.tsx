import { useState } from "react";

import { Newspaper, ThumbUp, X } from "@runlet/chat/components/icons";
import { useLinkPreview } from "@runlet/chat/lib/link-preview";
import type { FeedItem, FeedRating } from "@runlet/shared";

import { timeAgo } from "../../lib/time-ago";

/**
 * One story: where and when and the headline beside a picture, which keeps
 * its place while it loads so nothing jumps, then the assistant's summary
 * across the whole card. The headline and the picture open the page; the
 * summary is only for reading. Mirrors `FeedCard.swift`.
 */
export function FeedCard({
  item,
  onRate,
  onAsk
}: {
  item: FeedItem;
  onRate: (rating: FeedRating) => void;
  onAsk: () => void;
}) {
  const time = timeAgo(item.publishedAt ?? item.foundAt);
  return (
    <article className="card feed-card">
      <div className="feed-main">
        <div className="feed-text">
          <span className="feed-source">
            {item.source} · {time}
          </span>
          <h2>
            <a href={item.url} target="_blank" rel="noopener noreferrer">
              {item.title}
            </a>
          </h2>
        </div>
        {item.image ? (
          <Picture url={item.url} src={item.image} />
        ) : (
          <PreviewPicture url={item.url} />
        )}
      </div>
      <p className="feed-summary">{item.summary}</p>
      <div className="feed-foot">
        <span className="pill">{item.topic}</span>
        <button type="button" className="link-btn" onClick={onAsk}>
          Ask Runlet
        </button>
        <button
          type="button"
          className={`icon-btn ${item.liked ? "liked" : ""}`}
          aria-label="More like this"
          title="More like this"
          aria-pressed={item.liked}
          onClick={() => onRate(item.liked ? "none" : "like")}
        >
          <ThumbUp filled={item.liked} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Not interested"
          title="Not interested"
          onClick={() => onRate("hide")}
        >
          <X />
        </button>
      </div>
    </article>
  );
}

/** The page's own picture, for stories the search gave none. */
function PreviewPicture({ url }: { url: string }) {
  const preview = useLinkPreview(url);
  return <Picture url={url} src={preview?.image} />;
}

function Picture({ url, src }: { url: string; src: string | undefined }) {
  const [failed, setFailed] = useState(false);
  return (
    // The headline is the same link, so keyboards and screen readers skip this.
    <a
      className="feed-picture"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-hidden="true"
      tabIndex={-1}
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <Newspaper size={18} />
      )}
    </a>
  );
}
