import type { UIMessage } from "ai";
import { Fragment, useMemo } from "react";

import {
  artifactHistory,
  messageCreatedAt,
  needsTimeDivider,
  type MessageVersions
} from "@runlet/shared";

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
  /** Waiting for the assistant's first token. */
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
          return (
            <Fragment key={m.id}>
              {divider && <TimeDivider at={at} />}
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
            </Fragment>
          );
        })}
        {waiting && <TypingDots />}
      </div>
    </ArtifactContext>
  );
}
