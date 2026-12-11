import type { Think } from "@cloudflare/think";
import type { UIMessage } from "ai";

import {
  checkFeedback,
  deletedIds,
  versionStep,
  type MessageVersions
} from "@cot/shared";

import { log } from "../../log/logger";

/**
 * What these operations use of a chat: Think's message tree and socket,
 * some of which Think keeps protected (chat.ts `ops` hands them over).
 */
export type MessageOpsHost = {
  name: string;
  messages: UIMessage[];
  sql: Think<Env>["sql"];
  session: Pick<
    Think<Env>["session"],
    "sessionId" | "getMessage" | "deleteMessages"
  >;
  addMessages: Think<Env>["addMessages"];
  broadcast(message: string): void;
  syncMessagesFromStorage(): Promise<UIMessage[]>;
  updateMessageInHistory(message: UIMessage): Promise<unknown>;
};

type Host = MessageOpsHost;

type Row = {
  id: string;
  parent_id: string | null;
  seq: number;
  role: string;
};

/** Compaction summaries live in the tree too; they are never versions. */
const COMPACTION_PREFIX = "compaction_";

/**
 * Every message of the chat with its parent, oldest first. Think keeps a
 * chat as a tree (an edit or regenerate adds a sibling) but its API has no
 * way to list the children of the root, so the shape is read from its own
 * table. Only the ids are read here; messages are loaded and written through
 * the session API. Should the table change, versions just stop showing.
 */
function treeRows(host: Host): Row[] {
  try {
    return host.sql<Row>`
      SELECT id, parent_id, seq, role FROM cf_agents_session_messages
      WHERE session_id = ${host.session.sessionId}
      ORDER BY seq`.filter((row) => !row.id.startsWith(COMPACTION_PREFIX));
  } catch (error) {
    log
      .with({ chatId: host.name })
      .warn("chat", "Reading the message tree failed", {
        error: String(error)
      });
    return [];
  }
}

/** The versions of `row`: same parent and role, oldest first. */
function siblingsOf(rows: Row[], row: Row) {
  return rows.filter(
    (other) => other.parent_id === row.parent_id && other.role === row.role
  );
}

/** Sends clients the conversation as it now stands. */
async function broadcastMessages(host: Host) {
  const messages = await host.syncMessagesFromStorage();
  // The chat protocol's MSG_CHAT_MESSAGES frame, which Think's own
  // broadcaster (private) sends after its writes.
  host.broadcast(JSON.stringify({ type: "cf_agent_chat_messages", messages }));
}

/** `listVersions`: the shown messages that have siblings. */
export function listVersions(host: Host): MessageVersions {
  const rows = treeRows(host);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const versions: MessageVersions = {};
  for (const message of host.messages) {
    const row = byId.get(message.id);
    if (!row) continue;
    const siblings = siblingsOf(rows, row);
    if (siblings.length < 2) continue;
    versions[message.id] = {
      index: siblings.findIndex((s) => s.id === row.id),
      count: siblings.length
    };
  }
  return versions;
}

/**
 * `showVersion`: Think shows the path to the newest message, so the chosen
 * sibling and everything under it are written again, in their order and
 * under the same parents, which makes them the newest. Nothing is lost: the
 * version that was shown stays in the tree as a sibling.
 */
export async function showVersion(
  host: Host,
  messageId: unknown,
  delta: unknown
) {
  if (typeof messageId !== "string" || (delta !== 1 && delta !== -1)) {
    throw new Error("Bad version step.");
  }
  const rows = treeRows(host);
  const row = rows.find((r) => r.id === messageId);
  if (!row) throw new Error("That message is gone.");
  const siblings = siblingsOf(rows, row).map((r) => r.id);
  const target = versionStep(siblings, messageId, delta);
  if (!target) throw new Error("There's no other version that way.");
  const subtree = descendants(rows, target);
  const messages = await Promise.all(
    subtree.map((r) => host.session.getMessage(r.id))
  );
  // Without every message the copies couldn't be chained; touch nothing.
  if (messages.some((m) => m === null)) {
    throw new Error("That version couldn't be loaded.");
  }
  await host.session.deleteMessages(subtree.map((r) => r.id));
  for (const [i, r] of subtree.entries()) {
    // Trust boundary: Think stores UIMessages; SessionMessage is its
    // structural subset.
    const message = messages[i] as UIMessage;
    // oxlint-disable-next-line no-await-in-loop -- parents before children
    await host.addMessages([message], {
      parentId: r.parent_id,
      broadcast: false
    });
  }
  await broadcastMessages(host);
}

/** `root` and everything under it, oldest first (parents before children). */
function descendants(rows: Row[], root: string) {
  const inside = new Set([root]);
  // Rows are in seq order and a child is always newer than its parent.
  return rows.filter((row) => {
    if (row.id === root) return true;
    if (row.parent_id === null || !inside.has(row.parent_id)) return false;
    inside.add(row.id);
    return true;
  });
}

/**
 * `deleteMessage`: Think reattaches what followed the deleted messages to
 * the message before them, so the conversation stays one path. A deleted
 * question also takes its hidden answers (earlier regenerations) along.
 */
export async function deleteMessage(host: Host, messageId: unknown) {
  if (typeof messageId !== "string") throw new Error("Bad message id.");
  const ids = deletedIds(host.messages, messageId);
  if (ids.length === 0) throw new Error("That message is gone.");
  const shown = new Set(host.messages.map((m) => m.id));
  const questions = new Set(
    host.messages
      .filter((m) => m.role === "user" && ids.includes(m.id))
      .map((m) => m.id)
  );
  const rows = treeRows(host);
  const hidden = rows
    .filter(
      (row) =>
        row.parent_id !== null &&
        questions.has(row.parent_id) &&
        !shown.has(row.id)
    )
    .flatMap((row) => descendants(rows, row.id).map((r) => r.id));
  await host.session.deleteMessages([...ids, ...hidden]);
  await broadcastMessages(host);
}

/** `setFeedback`: kept in the reply's metadata, so every client sees it. */
export async function setFeedback(
  host: Host,
  messageId: unknown,
  value: unknown
) {
  const feedback = checkFeedback(value);
  const message = host.messages.find((m) => m.id === messageId);
  if (message?.role !== "assistant") {
    throw new Error("Only a reply takes feedback.");
  }
  const { feedback: _old, ...rest } =
    typeof message.metadata === "object" && message.metadata !== null
      ? (message.metadata as Record<string, unknown>)
      : {};
  await host.updateMessageInHistory({
    ...message,
    metadata: feedback ? { ...rest, feedback } : rest
  });
  await broadcastMessages(host);
  log.with({ chatId: host.name }).info("chat", "Reply feedback", {
    feedback: feedback ?? "cleared"
  });
}
