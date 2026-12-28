import {
  AVATAR_MAX,
  REPLY_STYLES,
  type PublicSettings,
  type ReplyStyle
} from "@runlet/shared";

type Set = <K extends keyof PublicSettings>(
  key: K,
  value: PublicSettings[K]
) => void;

/**
 * Who the assistant is: its name, the mark shown for it and the tone of its
 * replies. Mirrors the first rows of AssistantSection.swift.
 */
export function PersonaFields({
  draft,
  set
}: {
  draft: PublicSettings;
  set: Set;
}) {
  return (
    <>
      <div className="persona-row">
        <label className="persona-avatar">
          <span>Avatar</span>
          <input
            value={draft.assistantAvatar}
            maxLength={AVATAR_MAX}
            placeholder="✦"
            aria-describedby="avatar-hint"
            onChange={(e) => set("assistantAvatar", e.target.value)}
          />
        </label>
        <label className="grow">
          <span>Name</span>
          <input
            value={draft.assistantName}
            maxLength={40}
            onChange={(e) => set("assistantName", e.target.value)}
          />
        </label>
      </div>
      <p className="muted" id="avatar-hint">
        An emoji or a couple of letters; leave it empty for the spark.
      </p>
      <label>
        <span>Reply style</span>
        <select
          value={draft.replyStyle}
          onChange={(e) => set("replyStyle", e.target.value as ReplyStyle)}
        >
          {(Object.keys(REPLY_STYLES) as ReplyStyle[]).map((s) => (
            <option key={s} value={s}>
              {REPLY_STYLES[s].label}
            </option>
          ))}
        </select>
      </label>
      <p className="muted">{REPLY_STYLES[draft.replyStyle].hint}</p>
    </>
  );
}
