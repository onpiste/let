import type { Agent } from "agents";

import { checkChatModel, type ChatModel, type Settings } from "@runlet/shared";

type Host = Pick<Agent<Env>, "sql">;

/**
 * The model one chat runs on instead of the one in Settings, kept in the
 * chat's own SQLite so it goes when the chat does.
 */
export class ChatModelStore {
  private ready = false;

  constructor(private readonly host: Host) {}

  private ensure() {
    if (this.ready) return;
    this.host.sql`CREATE TABLE IF NOT EXISTS cot_chat_model (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      provider TEXT NOT NULL,
      model TEXT NOT NULL
    )`;
    this.ready = true;
  }

  get(): ChatModel | null {
    this.ensure();
    const [row] = this.host.sql<{ provider: string; model: string }>`
      SELECT provider, model FROM cot_chat_model WHERE id = 1`;
    if (!row) return null;
    try {
      return checkChatModel(row);
    } catch {
      return null;
    }
  }

  set(value: unknown) {
    const choice = checkChatModel(value);
    this.ensure();
    if (choice) {
      this.host.sql`INSERT OR REPLACE INTO cot_chat_model (id, provider, model)
        VALUES (1, ${choice.provider}, ${choice.model})`;
    } else {
      this.host.sql`DELETE FROM cot_chat_model`;
    }
  }
}

/**
 * Settings with the chat's own model, when it can run: a provider other
 * than Workers AI needs the user's key, which may have been removed since.
 */
export function withChatModel(
  settings: Settings,
  choice: ChatModel | null
): Settings {
  if (!choice) return settings;
  const { provider } = choice;
  if (provider !== "workers-ai" && !settings.apiKeys[provider]) {
    return settings;
  }
  return { ...settings, provider, model: choice.model };
}
