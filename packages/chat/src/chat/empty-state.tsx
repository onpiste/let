import type { User } from "@cot/shared";

import { greeting } from "../lib/greeting";
import type { ChatHost } from "../lib/host";

const NO_ACTIONS: ChatHost["actions"] = [];

const SUGGESTIONS = [
  "帮我规划一下今天要做的事",
  "Remind me in 10 minutes to stretch",
  "我叫什么名字？你还记得我什么？",
  "Help me write a polite follow-up email"
];

/** The greeting and starter prompts shown before the first message. */
export function EmptyState({
  user,
  actions = NO_ACTIONS,
  onSuggestion
}: {
  user: User;
  /** The host's actions, shown before the starter prompts. */
  actions?: ChatHost["actions"];
  onSuggestion: (text: string) => void;
}) {
  const suggestions = [
    ...actions,
    ...SUGGESTIONS.map((s) => ({ label: s, run: () => onSuggestion(s) }))
  ];
  return (
    <div className="hero">
      <h1 className="hero-title">
        {greeting()}, {user.name.split(" ")[0]}
      </h1>
      <p className="hero-sub">
        I'm Cot, your personal assistant. What's on your mind?
      </p>
      <div className="suggestions">
        {suggestions.map((s) => (
          <button key={s.label} className="suggestion" onClick={s.run}>
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
