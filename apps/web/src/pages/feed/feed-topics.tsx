import { useEffect, useState } from "react";

import { Plus, X } from "@cot/chat/components/icons";
import {
  FEED_GUIDANCE_LENGTH,
  FEED_TOPIC_COUNT,
  FEED_TOPIC_LENGTH,
  type FeedPatch,
  type FeedStatus
} from "@cot/shared";

import { FeedSources } from "./feed-sources";

/**
 * What the feed follows: topics to add and remove, a few the assistant
 * suggests, other sources, and guidance in the user's own words. Mirrors
 * `FeedTopicsView.swift`.
 */
export function FeedTopics({
  status,
  suggest,
  onUpdate,
  trySave
}: {
  status: FeedStatus;
  /** Topics from what the assistant knows of the user. */
  suggest: () => Promise<string[]>;
  onUpdate: (patch: FeedPatch) => void;
  /** Resolves to what went wrong, or null. */
  trySave: (patch: FeedPatch) => Promise<string | null>;
}) {
  const { topics } = status;
  const [topic, setTopic] = useState("");
  const [guidance, setGuidance] = useState(status.guidance);
  const [suggested, setSuggested] = useState<string[]>([]);
  const full = topics.length >= FEED_TOPIC_COUNT;

  useEffect(() => {
    let live = true;
    suggest()
      .then((found) => {
        if (live) setSuggested(found);
      })
      // A nicety: without it the user types their topics.
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [suggest]);

  const follow = (name: string) => onUpdate({ topics: [...topics, name] });
  const offers = suggested.filter((name) => !topics.includes(name));

  return (
    <section className="card">
      <h2>What do you want to follow?</h2>
      <p className="muted">
        Cot looks for news on these topics in quiet moments, a few times a day,
        and picks what suits you.
      </p>
      {topics.length > 0 && (
        <ul className="feed-chips" aria-label="Followed topics">
          {topics.map((name) => (
            <li key={name} className="feed-chip on">
              <span>{name}</span>
              <button
                type="button"
                aria-label={`Unfollow ${name}`}
                onClick={() =>
                  onUpdate({ topics: topics.filter((t) => t !== name) })
                }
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
          if (!topic.trim()) return;
          follow(topic);
          setTopic("");
        }}
      >
        <input
          aria-label="Topic"
          placeholder={
            full
              ? `${FEED_TOPIC_COUNT} topics is the most`
              : "AI models, Formula 1, your city…"
          }
          maxLength={FEED_TOPIC_LENGTH}
          disabled={full}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
        />
        <button
          className="primary-btn"
          type="submit"
          disabled={full || !topic.trim()}
        >
          Follow
        </button>
      </form>
      {offers.length > 0 && !full && (
        <>
          <h3>Suggested for you</h3>
          <ul className="feed-chips">
            {offers.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  className="feed-chip"
                  onClick={() => follow(name)}
                >
                  <Plus size={12} /> {name}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <FeedSources status={status} onUpdate={onUpdate} trySave={trySave} />
      <label>
        <span>Guidance (optional)</span>
        <textarea
          rows={2}
          maxLength={FEED_GUIDANCE_LENGTH}
          placeholder="More product launches and research, no gossip or stock prices"
          value={guidance}
          onChange={(e) => setGuidance(e.target.value)}
          onBlur={() => {
            if (guidance.trim() !== status.guidance) onUpdate({ guidance });
          }}
        />
      </label>
    </section>
  );
}
