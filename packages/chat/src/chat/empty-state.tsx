import type { User as UserInfo } from "@cot/shared";

import { Calendar, Clock, Mail, User } from "../components/icons";
import { greetingFor } from "../lib/greeting";
import { CotMark } from "./cot-mark";

// Mirrors EmptyStateView.swift: the same prompts, icons and order.
const SUGGESTIONS = [
  { text: "帮我规划一下今天要做的事", Icon: Calendar },
  { text: "Remind me in 10 minutes to stretch", Icon: Clock },
  { text: "我叫什么名字？你还记得我什么？", Icon: User },
  { text: "Help me write a polite follow-up email", Icon: Mail }
];

/**
 * The new-chat screen: a mark and greeting in the middle, starter prompts
 * just above the composer, and a soft glow rising from behind it. Every
 * new chat mounts it afresh, so the entrance plays each time.
 */
export function EmptyState({
  user,
  onSuggestion
}: {
  user: UserInfo;
  onSuggestion: (text: string) => void;
}) {
  return (
    <div className="home">
      <div className="home-glow" aria-hidden="true" />
      <div className="home-intro">
        <CotMark />
        <h1 className="home-title">
          {greetingFor(user.name.split(" ")[0] ?? "")}
        </h1>
        <p className="home-sub">
          I'm Cot, your personal assistant. What's on your mind?
        </p>
      </div>
      <ul className="home-suggestions">
        {SUGGESTIONS.map(({ text, Icon }, i) => (
          <li key={text} style={{ animationDelay: `${420 + i * 60}ms` }}>
            <button className="suggestion" onClick={() => onSuggestion(text)}>
              <Icon size={18} />
              <span>{text}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
