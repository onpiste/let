import { useEffect, useState } from "react";

import { Calendar, Mail } from "../components/icons";
import { api } from "../lib/assistant-rpc";
import { devLog } from "../lib/dev-log";
import type { ActivityMenu } from "./activity-panel";

/**
 * The assistant's own places: its scheduled tasks and its inbox, each with
 * how many. Mirrors `links` in ActivityView.swift.
 */
export function ActivityLinks({ menu }: { menu: ActivityMenu }) {
  const { agent, connected, unread } = menu;
  // Null until counted; the row works without it.
  const [tasks, setTasks] = useState<number | null>(null);
  useEffect(() => {
    if (!connected) return;
    api(agent)
      .listTasks()
      .then((list) => setTasks(list.length))
      .catch((e: unknown) =>
        devLog.warn("chat", "Counting tasks failed", { error: String(e) })
      );
  }, [agent, connected]);
  return (
    <section className="activity-section">
      <button className="history-nav" onClick={menu.onTasks}>
        <Calendar /> Scheduled tasks
        <span className="activity-value">{tasks}</span>
      </button>
      <button className="history-nav" onClick={menu.onInbox}>
        <Mail /> Inbox
        {unread > 0 && (
          <span className="activity-value attention">{unread} unread</span>
        )}
      </button>
    </section>
  );
}
