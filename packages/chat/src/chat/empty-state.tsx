import type { ChatSummary, User as UserInfo } from "@runlet/shared";

import { Calendar, Clock, Mail, Reply, User } from "../components/icons";
import { greetingFor } from "../lib/greeting";
import { RunletMark } from "./runlet-mark";

// Mirrors EmptyStateView.swift: the same prompts, icons and order.
const SUGGESTIONS = [
  { text: "帮我规划一下今天要做的事", Icon: Calendar },
  { text: "Remind me in 10 minutes to stretch", Icon: Clock },
  { text: "我叫什么名字？你还记得我什么？", Icon: User },
  { text: "Help me write a polite follow-up email", Icon: Mail }
];

/**
 * The new-chat screen: the assistant's mark and a greeting in the middle,
 * starter prompts just above the composer (led by the last conversation,
 * to pick it up again), and a soft glow rising from behind it. Every new
 * chat mounts it afresh, so the entrance plays each time.
 */
export function EmptyState({
  user,
  name,
  avatar,
  recent,
  topic,
  onSuggestion,
  onContinue
}: {
  user: UserInfo;
  /** The assistant's name and avatar from settings ("" shows the spark). */
  name: string;
  avatar: string;
  /** The conversation to offer to continue, if any. */
  recent: ChatSummary | null;
  /** A chat of its own for one subject, not the main chat. */
  topic: boolean;
  onSuggestion: (text: string) => void;
  onContinue: (id: string) => void;
}) {
  const rows = [
    ...(recent
      ? [
          {
            key: `continue:${recent.id}`,
            Icon: Reply,
            label: `Continue “${recent.title}”`,
            onClick: () => onContinue(recent.id)
          }
        ]
      : []),
    ...SUGGESTIONS.map(({ text, Icon }) => ({
      key: text,
      Icon,
      label: text,
      onClick: () => onSuggestion(text)
    }))
  ];
  return (
    <div className="home">
      <div className="home-glow" aria-hidden="true" />
      <div className="home-intro">
        {avatar ? (
          <span className="home-mark home-avatar" aria-hidden="true">
            {avatar}
          </span>
        ) : (
          <RunletMark />
        )}
        <h1 className="home-title">
          {greetingFor(user.name.split(" ")[0] ?? "")}
        </h1>
        <p className="home-sub">
          {topic
            ? "A separate chat for one thing. What are we working on?"
            : `I'm ${name}, your personal assistant. What's on your mind?`}
        </p>
      </div>
      <ul className="home-suggestions">
        {rows.map(({ key, Icon, label, onClick }, i) => (
          <li key={key} style={{ animationDelay: `${420 + i * 60}ms` }}>
            <button className="suggestion" onClick={onClick}>
              <Icon size={18} />
              <span
                className={key.startsWith("continue:") ? "truncate" : undefined}
              >
                {label}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
