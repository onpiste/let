import { callable } from "agents";

import type { FeedPatch, FeedRating } from "@cot/shared";

import { Feed, type FeedRun } from "../../feed/feed";
import { AssistantProfile } from "./assistant-profile";
import type { ChatDirectory } from "./chat-directory";
import { ChatHistory } from "./history";
import { languageModelFor } from "./model";

/**
 * The assistant's feed (src/feed): its callables and the schedule that
 * refreshes it. `Assistant` extends this; like `AssistantProfile`, the split
 * only keeps each file to one job.
 */
export abstract class AssistantFeed extends AssistantProfile {
  protected abstract readonly chats: ChatDirectory;

  protected get history() {
    return new ChatHistory(this);
  }

  protected get feed() {
    return new Feed({
      env: this.env,
      agent: this,
      store: this.store,
      model: () => languageModelFor(this.store.getSettings(), this.env),
      browser: () => this.env.BROWSER_LINK.getByName(this.name),
      chatting: (quietMs) => this.history.active(quietMs),
      chatTitles: () => this.history.list().map((chat) => chat.title),
      startChat: (message) => this.chats.startWith(message)
    });
  }

  @callable()
  async listFeed(cursor: number | null) {
    return this.feed.page(cursor);
  }

  @callable()
  async getFeedStatus() {
    return this.feed.status();
  }

  @callable()
  async updateFeed(patch: FeedPatch) {
    return this.feed.update(patch);
  }

  @callable()
  async refreshFeed() {
    return this.feed.request();
  }

  @callable()
  async markFeedSeen() {
    await this.feed.seen();
  }

  @callable()
  async rateFeedItem(id: number, rating: FeedRating) {
    this.feed.rate(id, rating);
  }

  @callable()
  async askAboutFeedItem(id: number) {
    return this.feed.ask(id);
  }

  @callable()
  async suggestFeedTopics() {
    return this.feed.suggest();
  }

  /** The feed's schedule fires here. */
  async runFeed(run: FeedRun) {
    this.store.ensureTables();
    await this.feed.run(run);
  }
}
