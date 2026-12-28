import type { Agent } from "agents";

import {
  applySettingsPatch,
  DEFAULT_SETTINGS,
  type MemoryItem,
  type Settings,
  type SettingsPatch,
  type Skill
} from "@runlet/shared";

import { isAllowed } from "../../auth/session";
import type { FeedState } from "../../feed/state";
import type { AppsRecord } from "../../integrations/composio/apps";
import type { EmailConfig } from "../../integrations/email/config";
import type { TelegramConfig } from "../../integrations/telegram/config";
import type { Memory } from "../common/prompt";
import type { UsageRecord } from "../common/usage";
import type { WebUsageRecord } from "../common/web-usage";

type SettingsKey =
  | "settings"
  | "owner_email"
  | "owner_name"
  | "telegram"
  | "email"
  | "usage"
  | "web_usage"
  | "feed"
  | "apps";

/**
 * The Think assistant's own SQLite tables: `memories`, and a key/value
 * `settings` table for the user's settings, owner email, Telegram bot and
 * email address, Composio session, the feed's topics, and message and web
 * search usage.
 */
export class AssistantStore {
  constructor(private readonly db: Pick<Agent<Env>, "sql">) {}

  // Think calls getMessengers() before onStart(), so anything that reads
  // these tables first makes sure they exist.
  ensureTables() {
    this.db.sql`CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`;
    this.db.sql`CREATE TABLE IF NOT EXISTS skills (
      name TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      instructions TEXT NOT NULL
    )`;
    this.db.sql`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`;
  }

  // ── Key/value ───────────────────────────────────────────────────────

  private read(key: SettingsKey) {
    const [row] = this.db.sql<{ value: string }>`
      SELECT value FROM settings WHERE key = ${key}`;
    return row?.value ?? null;
  }

  private write(key: SettingsKey, value: string) {
    this.db.sql`INSERT OR REPLACE INTO settings (key, value)
      VALUES (${key}, ${value})`;
  }

  private remove(key: SettingsKey) {
    this.db.sql`DELETE FROM settings WHERE key = ${key}`;
  }

  getSettings(): Settings {
    const value = this.read("settings");
    return value
      ? { ...DEFAULT_SETTINGS, ...(JSON.parse(value) as Partial<Settings>) }
      : DEFAULT_SETTINGS;
  }

  /** Applies a patch from the settings page and returns the result. */
  updateSettings(patch: SettingsPatch) {
    const next = applySettingsPatch(this.getSettings(), patch);
    this.write("settings", JSON.stringify(next));
    return next;
  }

  getOwnerEmail() {
    return this.read("owner_email");
  }

  /** The owner's email while it is still in ALLOWED_EMAILS. */
  allowedOwner(env: Env) {
    const email = this.getOwnerEmail();
    return email && isAllowed(email, env) ? email : null;
  }

  getOwnerName() {
    return this.read("owner_name");
  }

  setOwner(email: string, name: string) {
    this.write("owner_email", email);
    this.write("owner_name", name);
  }

  getTelegramConfig(): TelegramConfig | null {
    const value = this.read("telegram");
    return value ? (JSON.parse(value) as TelegramConfig) : null;
  }

  saveTelegramConfig(config: TelegramConfig | null) {
    if (config) this.write("telegram", JSON.stringify(config));
    else this.remove("telegram");
  }

  getEmailConfig(): EmailConfig | null {
    const value = this.read("email");
    return value ? (JSON.parse(value) as EmailConfig) : null;
  }

  saveEmailConfig(config: EmailConfig) {
    this.write("email", JSON.stringify(config));
  }

  getUsage(): UsageRecord | null {
    const value = this.read("usage");
    return value ? (JSON.parse(value) as UsageRecord) : null;
  }

  saveUsage(usage: UsageRecord) {
    this.write("usage", JSON.stringify(usage));
  }

  getWebUsage(): WebUsageRecord | null {
    const value = this.read("web_usage");
    return value ? (JSON.parse(value) as WebUsageRecord) : null;
  }

  saveWebUsage(record: WebUsageRecord) {
    this.write("web_usage", JSON.stringify(record));
  }

  getAppsRecord(): AppsRecord | null {
    const value = this.read("apps");
    return value ? (JSON.parse(value) as AppsRecord) : null;
  }

  saveAppsRecord(record: AppsRecord | null) {
    if (record) this.write("apps", JSON.stringify(record));
    else this.remove("apps");
  }

  getFeedState(): Partial<FeedState> {
    const value = this.read("feed");
    return value ? (JSON.parse(value) as Partial<FeedState>) : {};
  }

  saveFeedState(state: FeedState) {
    this.write("feed", JSON.stringify(state));
  }

  // ── Memories ────────────────────────────────────────────────────────

  listMemories() {
    return this.db.sql<Memory>`SELECT id, content FROM memories ORDER BY id`;
  }

  addMemory(content: string) {
    this.db.sql`INSERT INTO memories (content) VALUES (${content})`;
  }

  removeMemory(id: number) {
    this.db.sql`DELETE FROM memories WHERE id = ${id}`;
  }

  /** For the settings page: with dates, as ISO timestamps. */
  memoryItems(): MemoryItem[] {
    return this.db.sql<{ id: number; content: string; created_at: string }>`
      SELECT id, content, created_at FROM memories ORDER BY id`.map((m) => ({
      id: m.id,
      content: m.content,
      // SQLite's datetime('now') is UTC without the zone.
      createdAt: `${m.created_at.replace(" ", "T")}Z`
    }));
  }

  /** Replaces a memory's text; an edit counts as remembering it anew. */
  updateMemory(id: number, content: string) {
    this.db.sql`UPDATE memories SET content = ${content},
      created_at = datetime('now') WHERE id = ${id}`;
  }

  // ── Skills ──────────────────────────────────────────────────────────

  listSkills() {
    return this.db.sql<Skill>`
      SELECT name, description, instructions FROM skills ORDER BY name`;
  }

  saveSkill(skill: Skill) {
    this.db.sql`INSERT OR REPLACE INTO skills (name, description, instructions)
      VALUES (${skill.name}, ${skill.description}, ${skill.instructions})`;
  }

  removeSkill(name: string) {
    this.db.sql`DELETE FROM skills WHERE name = ${name}`;
  }
}
