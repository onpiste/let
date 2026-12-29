import type { UIMessage } from "ai";
import { Fragment, useMemo } from "react";

import {
  artifactHistory,
  messageCreatedAt,
  needsTimeDivider,
  shownInChat,
  type MessageVersions
} from "@cot/shared";

import { ArtifactContext } from "./artifact-context";
import { Message, type MessageOps } from "./message";
import { TypingDots } from "./thinking";
import { TimeDivider } from "./time-divider";

/** The conversation, with the time shown after a long pause. */
export function MessageList({
  messages,
  busy,
  waiting,
  editingId,
  foundId,
  versions,
  toolLabels,
  artifactFrame,
  ops
}: {
  messages: UIMessage[];
  /** A turn is streaming; the last message may still change. */
  busy: boolean;
  /** The assistant is thinking or using tools, out of sight. */
  waiting: boolean;
  /** The user message whose edit box is open. */
  editingId: string | null;
  /** The find bar's current match. */
  foundId: string | null;
  versions: MessageVersions;
  toolLabels: Record<string, string>;
  /** See `ChatHost.artifactFrame`. */
  artifactFrame?: string;
  ops: MessageOps;
}) {
  const artifacts = useMemo(
    () => ({ history: artifactHistory(messages), frameUrl: artifactFrame }),
    [messages, artifactFrame]
  );
  return (
    <ArtifactContext value={artifacts}>
      <div className="messages">
        {messages.map((m, i) => {
          const at = messageCreatedAt(m);
          const previous = messages[i - 1];
          const divider =
            at !== undefined &&
            previous !== undefined &&
            needsTimeDivider(messageCreatedAt(previous), at);
          // Only the typing dots until the reply has something for the chat.
          const running = busy && i === messages.length - 1;
          const unseen =
            running &&
            m.role === "assistant" &&
            !shownInChat(m.parts, false).includes(true);
          return (
            <Fragment key={m.id}>
              {divider && <TimeDivider at={at} />}
              {!unseen && (
                <Message
                  m={m}
                  isLast={i === messages.length - 1}
                  busy={busy}
                  editing={editingId === m.id}
                  found={foundId === m.id}
                  version={versions[m.id]}
                  toolLabels={toolLabels}
                  ops={ops}
                />
              )}
            </Fragment>
          );
        })}
        {waiting && <TypingDots />}
      </div>
    </ArtifactContext>
  );
}
