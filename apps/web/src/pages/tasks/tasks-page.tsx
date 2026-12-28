import { useAgent } from "agents/react";
import { useCallback, useEffect, useState } from "react";

import { ChevronLeft } from "@runlet/chat/components/icons";
import { api } from "@runlet/chat/lib/assistant-rpc";
import { errorText } from "@runlet/chat/lib/errors";
import { ASSISTANT, type ScheduledTask } from "@runlet/shared";

import { groupTasks } from "../../lib/tasks";
import { TaskCard } from "./task-card";

/**
 * Every scheduled task under the day it next runs; open one for its details and
 * pause / resume / delete buttons. Changing a task's text or time is done
 * in words: "Edit" opens the chat with a draft.
 */
export function TasksPage({
  onBack,
  onEditInChat
}: {
  onBack: () => void;
  onEditInChat: (draft: string) => void;
}) {
  const [tasks, setTasks] = useState<ScheduledTask[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);
  const agent = useAgent({
    agent: ASSISTANT.agent,
    basePath: ASSISTANT.basePath,
    onOpen: useCallback(() => setEpoch((n) => n + 1), [])
  });

  useEffect(() => {
    if (epoch === 0) return;
    api(agent)
      .listTasks()
      .then(setTasks)
      .catch((e: unknown) => setError(errorText(e)));
  }, [agent, epoch]);

  const run = async (action: Promise<ScheduledTask[]>) => {
    try {
      setTasks(await action);
      setError(null);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="flex items-center gap-2">
          <button className="back-btn" onClick={onBack}>
            <ChevronLeft /> Back
          </button>
          <span className="font-semibold tracking-tight">Tasks</span>
        </div>
      </header>
      <main className="scroll">
        <div className="column settings">
          <p className="muted">
            Reminders and recurring tasks. Open one for its details; to change
            it, press Edit and say what you want, e.g. “move it to 9am”.
          </p>
          {error && <p className="error">{error}</p>}
          {!tasks && !error && <p className="muted">Loading…</p>}
          {tasks?.length === 0 && <p className="muted">No tasks yet.</p>}
          {groupTasks(tasks ?? []).map(({ title, items }) => (
            <section key={title} className="task-group">
              <h2>{title}</h2>
              {items.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onEdit={() =>
                    onEditInChat(
                      `Change the task "${task.title}" (id ${task.id}): `
                    )
                  }
                  onToggle={() =>
                    void run(
                      task.paused
                        ? api(agent).resumeTask(task.id)
                        : api(agent).pauseTask(task.id)
                    )
                  }
                  onDelete={() => {
                    if (confirm("Delete this task?")) {
                      void run(api(agent).deleteTask(task.id));
                    }
                  }}
                />
              ))}
            </section>
          ))}
        </div>
      </main>
    </div>
  );
}
