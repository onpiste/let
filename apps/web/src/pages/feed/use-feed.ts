import { useAgent } from "agents/react";
import { useCallback, useEffect, useState } from "react";

import { api } from "@cot/chat/lib/assistant-rpc";
import { errorText } from "@cot/chat/lib/errors";
import { feedStatusOf } from "@cot/chat/lib/feed";
import { parseEvent } from "@cot/chat/lib/inbox";
import {
  ASSISTANT,
  feedLabels,
  type FeedItem,
  type FeedPatch,
  type FeedRating,
  type FeedStatus
} from "@cot/shared";

/**
 * The feed's stories and settings over the page's own socket. `feed` events
 * (a refresh ended, topics changed on another device) reload the list.
 * Mirrors `FeedModel.swift`.
 */
export function useFeed() {
  const [status, setStatus] = useState<FeedStatus | null>(null);
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    onOpen: useCallback(() => setEpoch((n) => n + 1), []),
    onMessage: useCallback((message: MessageEvent) => {
      const update = feedStatusOf(parseEvent(message.data));
      if (update) setStatus(update);
    }, [])
  });

  const fail = (e: unknown) => setError(errorText(e));
  const run = useCallback(async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  }, []);

  useEffect(() => {
    if (epoch === 0) return;
    api(agent).getFeedStatus().then(setStatus).catch(fail);
  }, [agent, epoch]);

  // Reload when the stories may have changed: a refresh that ended, or a
  // topic or RSS feed dropped with its stories.
  const version =
    status && `${status.refreshedAt} ${feedLabels(status).join()}`;
  useEffect(() => {
    if (version === null) return;
    api(agent)
      .listFeed(null)
      .then((page) => {
        setItems(page.items);
        setNext(page.next);
        return api(agent).markFeedSeen();
      })
      .catch(fail);
  }, [agent, version]);

  const more = useCallback(() => {
    if (next === null) return;
    void run(async () => {
      const page = await api(agent).listFeed(next);
      setItems((old) => [...(old ?? []), ...page.items]);
      setNext(page.next);
    });
  }, [agent, next, run]);

  /** Shown at once; a failure says so and the next load puts it right. */
  const rate = (id: number, rating: FeedRating) => {
    setItems(
      (old) =>
        old
          ?.filter((item) => item.id !== id || rating !== "hide")
          .map((item) =>
            item.id === id
              ? Object.assign({}, item, { liked: rating === "like" })
              : item
          ) ?? null
    );
    void run(() => api(agent).rateFeedItem(id, rating));
  };

  return {
    status,
    items,
    error,
    hasMore: next !== null,
    more,
    rate,
    refresh: () =>
      void run(async () => setStatus(await api(agent).refreshFeed())),
    update: (patch: FeedPatch) =>
      void run(async () => setStatus(await api(agent).updateFeed(patch))),
    /** For a form that shows the problem itself; null when it was saved. */
    trySave: async (patch: FeedPatch) => {
      try {
        setStatus(await api(agent).updateFeed(patch));
        return null;
      } catch (e) {
        return errorText(e);
      }
    },
    /** Starts a chat about a story, then calls `onStarted`. */
    ask: (id: number, onStarted: () => void) =>
      void run(async () => {
        await api(agent).askAboutFeedItem(id);
        onStarted();
      }),
    suggest: useCallback(() => api(agent).suggestFeedTopics(), [agent])
  };
}
