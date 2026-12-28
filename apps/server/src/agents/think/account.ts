import {
  toPublicSettings,
  type AccountExport,
  type AppsStatus
} from "@runlet/shared";

import { feedState } from "../../feed/state";
import { addresses } from "../../integrations/email/addresses";
import { findPersonal, personalInstanceId } from "../../knowledge/instances";
import { log } from "../../log/logger";
import type { ChatDirectory } from "./chat-directory";
import { chatsMarkdown } from "./chats-markdown";
import type { AssistantStore } from "./store";

/** What exporting and deleting an account reach of the assistant. */
export type AccountHost = {
  env: Env;
  /** The assistant's name, `google:<sub>`. */
  owner: string;
  store: AssistantStore;
  chats: ChatDirectory;
  telegram: { disconnect(): Promise<unknown> };
  apps: {
    status(): Promise<AppsStatus>;
    disconnect(slug: string): Promise<AppsStatus>;
  };
  storage: DurableObjectStorage;
};

/** The text of `ACCOUNT_EXPORT_PATH` or `CHATS_EXPORT_PATH`. */
export async function exportText(host: AccountHost, what: "account" | "chats") {
  return what === "chats"
    ? chatsMarkdown(host.chats.exportAll())
    : JSON.stringify(await exportAccount(host));
}

/** Everything the account holds, for `ACCOUNT_EXPORT_PATH`. */
async function exportAccount(host: AccountHost): Promise<AccountExport> {
  const { store } = host;
  const email = store.getOwnerEmail();
  const chats: AccountExport["chats"] = [];
  for await (const chat of host.chats.exportAll()) chats.push(chat);
  const feed = feedState(store);
  return {
    format: "runlet-export",
    version: 1,
    exportedAt: new Date().toISOString(),
    owner: email ? { email, name: store.getOwnerName() ?? "" } : null,
    settings: toPublicSettings(store.getSettings()),
    memories: store.memoryItems(),
    skills: store.listSkills(),
    feed: {
      topics: feed.topics,
      rss: feed.rss,
      guidance: feed.guidance
    },
    chats
  };
}

/**
 * Deletes the account's data: what lives outside this Durable Object first
 * (Telegram webhook, connected apps, email alias, knowledge base, chat
 * agents), each on its own so one failure doesn't keep the rest, then all
 * of this object's storage. The caller restarts the object afterwards.
 */
export async function deleteAccount(host: AccountHost) {
  const { env, owner } = host;
  const steps: [string, () => Promise<unknown>][] = [
    ["Telegram bot", () => host.telegram.disconnect()],
    ["connected apps", () => disconnectApps(host)],
    [
      "email address",
      () => addresses(env).release(owner.slice("google:".length))
    ],
    ["knowledge base", () => deleteKnowledge(env, owner)],
    ["chats", () => host.chats.removeAll()]
  ];
  for (const [what, step] of steps) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- in order, and each may fail alone
      await step();
    } catch (error) {
      log.warn("account", `Deleting the ${what} failed`, {
        error: String(error)
      });
    }
  }
  await host.storage.deleteAlarm();
  await host.storage.deleteAll();
  log.info("account", "Account deleted");
}

async function disconnectApps(host: AccountHost) {
  const { available, apps } = await host.apps.status();
  if (!available) return;
  await Promise.all(
    apps.filter((a) => a.connected).map((a) => host.apps.disconnect(a.slug))
  );
}

async function deleteKnowledge(env: Env, owner: string) {
  if (!(await findPersonal(env, owner))) return;
  await env.AI_SEARCH.delete(await personalInstanceId(owner));
}
