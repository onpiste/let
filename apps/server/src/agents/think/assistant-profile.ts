import { Think } from "@cloudflare/think";
import { callable } from "agents";

import {
  checkMemoryContent,
  checkMemoryId,
  toPublicSettings,
  type SettingsPatch,
  type Skill
} from "@cot/shared";

import { log } from "../../log/logger";
import { deleteSkill, saveSkill } from "./skill-save";
import { AssistantStore } from "./store";

/** Most memories one account keeps; the prompt carries them all. */
const MEMORY_COUNT = 200;

/**
 * The part of the assistant the user shapes by hand: settings, skills,
 * long-term memories, each read and written straight from its own tables,
 * and the browser they linked with the Cot extension.
 * `Assistant` (assistant.ts) extends it with chats, integrations and the
 * rest; the class split only keeps each file to one job.
 */
export abstract class AssistantProfile extends Think<Env> {
  // A getter, not a field: Think calls getMessengers() before field init.
  protected get store() {
    return new AssistantStore(this);
  }

  /**
   * Left over from the Feed, which was removed in December 2026: the refresh
   * it had planned still fires once, and clears what it kept. Can go once
   * every deployment has run it.
   */
  async runFeed() {
    this.sql`DROP TABLE IF EXISTS feed_items`;
    this.sql`DELETE FROM settings WHERE key = 'feed'`;
  }

  // ── Settings (callables) ────────────────────────────────────────────

  @callable()
  async getSettings() {
    return toPublicSettings(this.store.getSettings());
  }

  @callable()
  async updateSettings(patch: SettingsPatch) {
    return toPublicSettings(this.store.updateSettings(patch));
  }

  // ── Skills (callables) ──────────────────────────────────────────────

  @callable()
  async listSkills() {
    return this.store.listSkills();
  }

  @callable()
  async saveSkill(skill: Skill) {
    return saveSkill(this.store, skill);
  }

  @callable()
  async deleteSkill(name: string) {
    return deleteSkill(this.store, name);
  }

  // ── Memories (callables) ────────────────────────────────────────────

  @callable()
  async listMemories() {
    return this.store.memoryItems();
  }

  @callable()
  async saveMemory(id: number | null, content: string) {
    const text = checkMemoryContent(content);
    if (id === null) {
      if (this.store.memoryItems().length >= MEMORY_COUNT) {
        throw new Error(`You can keep up to ${MEMORY_COUNT} memories.`);
      }
      this.store.addMemory(text);
    } else {
      this.store.updateMemory(checkMemoryId(id), text);
    }
    // No text: memories are personal.
    log.info("memory", id === null ? "Memory added" : "Memory edited");
    return this.store.memoryItems();
  }

  @callable()
  async deleteMemory(id: number) {
    this.store.removeMemory(checkMemoryId(id));
    log.info("memory", "Memory deleted");
    return this.store.memoryItems();
  }

  // ── Browser link (callable; browser-link/link.ts) ────────────────────

  @callable()
  async getBrowserStatus() {
    return await this.env.BROWSER_LINK.getByName(this.name).status();
  }
}
