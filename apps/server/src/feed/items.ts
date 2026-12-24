import type { Agent } from "agents";

import {
  FEED_PAGE_SIZE,
  type FeedItem,
  type FeedPage,
  type FeedRating
} from "@cot/shared";

import { stableUrl } from "./posts";

type Row = {
  id: number;
  topic: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  image: string | null;
  published_at: string | null;
  found_at: string;
  rating: FeedRating;
};

export type NewFeedItem = Omit<FeedItem, "id" | "foundAt" | "liked">;

/** Older stories are dropped; hidden ones stay that long so they don't return. */
const KEEP = 500;

/** The feed's stories, in the assistant's SQLite. */
export class FeedItems {
  constructor(private readonly db: Pick<Agent<Env>, "sql">) {
    this.db.sql`CREATE TABLE IF NOT EXISTS feed_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      source TEXT NOT NULL,
      image TEXT,
      published_at TEXT,
      found_at TEXT NOT NULL,
      rating TEXT NOT NULL DEFAULT 'none'
    )`;
  }

  page(before: number | null): FeedPage {
    // One extra row says whether another page follows.
    const rows = this.db.sql<Row>`SELECT * FROM feed_items
      WHERE rating != 'hide' AND id < ${before ?? Number.MAX_SAFE_INTEGER}
      ORDER BY id DESC LIMIT ${FEED_PAGE_SIZE + 1}`;
    const items = rows.slice(0, FEED_PAGE_SIZE).map(
      (row): FeedItem => ({
        id: row.id,
        topic: row.topic,
        title: row.title,
        summary: row.summary,
        url: row.url,
        source: row.source,
        image: row.image,
        publishedAt: row.published_at,
        foundAt: row.found_at,
        liked: row.rating === "like"
      })
    );
    const last = items.at(-1);
    return {
      items,
      next: rows.length > FEED_PAGE_SIZE && last ? last.id : null
    };
  }

  url(id: number) {
    const [row] = this.db.sql<{ url: string }>`
      SELECT url FROM feed_items WHERE id = ${id}`;
    return row?.url ?? null;
  }

  /** Whether it was filed before, under this link or with another token. */
  has(url: string) {
    const stable = stableUrl(url);
    const [row] = this.db.sql<{ id: number }>`
      SELECT id FROM feed_items WHERE url = ${url}
      OR (${stable === url ? 0 : 1} AND url LIKE ${`${stable}%`}) LIMIT 1`;
    return row !== undefined;
  }

  /** Adds a refresh's picks, the best first, and drops the oldest stories. */
  add(items: NewFeedItem[]) {
    const now = new Date().toISOString();
    // The list shows the highest id first, so the best goes in last.
    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (!item) continue;
      this.db.sql`INSERT OR IGNORE INTO feed_items
        (topic, title, summary, url, source, image, published_at, found_at)
        VALUES (${item.topic}, ${item.title}, ${item.summary}, ${item.url},
          ${item.source}, ${item.image}, ${item.publishedAt}, ${now})`;
    }
    this.db.sql`DELETE FROM feed_items WHERE id NOT IN
      (SELECT id FROM feed_items ORDER BY id DESC LIMIT ${KEEP})`;
  }

  rate(id: number, rating: FeedRating) {
    this.db.sql`UPDATE feed_items SET rating = ${rating} WHERE id = ${id}`;
  }

  /** Forgets the stories of topics and places no longer followed. */
  keepTopics(topics: string[]) {
    const rows = this.db.sql<{ topic: string }>`
      SELECT DISTINCT topic FROM feed_items`;
    for (const { topic } of rows) {
      if (topics.includes(topic)) continue;
      this.db.sql`DELETE FROM feed_items WHERE topic = ${topic}`;
    }
  }

  newestId() {
    const [row] = this.db.sql<{ id: number | null }>`
      SELECT MAX(id) AS id FROM feed_items`;
    return row?.id ?? 0;
  }

  countAfter(id: number) {
    const [row] = this.db.sql<{ n: number }>`
      SELECT COUNT(*) AS n FROM feed_items
      WHERE id > ${id} AND rating != 'hide'`;
    return row?.n ?? 0;
  }

  /** The latest titles with this rating, for the model that picks. */
  titles(rating: FeedRating, limit: number) {
    return this.db.sql<{ title: string }>`
      SELECT title FROM feed_items WHERE rating = ${rating}
      ORDER BY id DESC LIMIT ${limit}`.map((row) => row.title);
  }
}
