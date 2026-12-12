import { useEffect, useState, type FormEvent } from "react";

import { api, type AgentHandle } from "@cot/chat/lib/assistant-rpc";
import { errorText } from "@cot/chat/lib/errors";
import { MEMORY_LENGTH, type MemoryItem } from "@cot/shared";

/**
 * What the assistant remembers about the user: read, edit, delete, or add a
 * fact by hand. Mirrors MemorySection.swift.
 */
export function MemorySettings({
  agent,
  epoch
}: {
  agent: AgentHandle;
  epoch: number;
}) {
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  /** The memory being edited (null: a new one) and its text. */
  const [draft, setDraft] = useState<{ id: number | null; text: string }>({
    id: null,
    text: ""
  });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (epoch === 0) return;
    api(agent)
      .listMemories()
      .then(setMemories)
      .catch((e: unknown) => setError(errorText(e)));
  }, [agent, epoch]);

  const run = (call: Promise<MemoryItem[]>) => {
    setError(null);
    call.then(setMemories).catch((e: unknown) => setError(errorText(e)));
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    const { id, text } = draft;
    setDraft({ id: null, text: "" });
    run(api(agent).saveMemory(id, text));
  };

  return (
    <section className="card">
      <h2>Memory</h2>
      <p className="muted">
        Facts the assistant keeps about you across chats. It adds them as you
        talk; you can correct or remove any of them here.
      </p>
      {memories.length === 0 ? (
        <p className="muted">Nothing remembered yet.</p>
      ) : (
        <ul className="list">
          {memories.map((memory) => (
            <li key={memory.id}>
              <div>
                <div>{memory.content}</div>
                <div className="muted small">
                  {new Date(memory.createdAt).toLocaleDateString()}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    setDraft({ id: memory.id, text: memory.content })
                  }
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="link-btn danger"
                  onClick={() => run(api(agent).deleteMemory(memory.id))}
                >
                  Forget
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form className="stack-form" onSubmit={save}>
        <textarea
          required
          rows={2}
          value={draft.text}
          maxLength={MEMORY_LENGTH}
          placeholder="Something to remember, e.g. “I'm vegetarian”"
          onChange={(e) => setDraft({ ...draft, text: e.target.value })}
        />
        <div className="flex gap-2">
          <button type="submit" className="primary-btn">
            {draft.id === null ? "Remember" : "Save change"}
          </button>
          {draft.id !== null && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setDraft({ id: null, text: "" })}
            >
              Cancel
            </button>
          )}
        </div>
      </form>
      {error && <p className="error">{error}</p>}
    </section>
  );
}
