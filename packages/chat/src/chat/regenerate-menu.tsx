import type { ChatModel, ProviderId } from "@cot/shared";

import { ChevronDown } from "../components/icons";
import { modelLabel, type ModelGroup } from "./chat-model-picker";

/**
 * "Regenerate with…": a small chevron beside Regenerate that answers again
 * with another model, this once (the chat keeps its own). A native select
 * under the icon, so it works by keyboard and touch. Mirrors the
 * "Regenerate with" submenu in `MessageRow.swift`.
 */
export function RegenerateMenu({
  groups,
  onPick
}: {
  groups: ModelGroup[];
  onPick: (model: ChatModel) => void;
}) {
  return (
    <label className="msg-action regen-menu" title="Regenerate with…">
      <ChevronDown />
      <select
        aria-label="Regenerate with another model"
        value=""
        onChange={(e) => {
          const value = e.target.value;
          const at = value.indexOf("|");
          if (at < 0) return;
          onPick({
            provider: value.slice(0, at) as ProviderId,
            model: value.slice(at + 1)
          });
        }}
      >
        <option value="" disabled>
          Regenerate with…
        </option>
        {groups.map((g) => (
          <optgroup key={g.provider} label={g.label}>
            {g.models.map((m) => (
              <option key={m} value={`${g.provider}|${m}`}>
                {modelLabel(m)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
