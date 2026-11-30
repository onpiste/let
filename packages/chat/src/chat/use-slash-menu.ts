import type { KeyboardEvent } from "react";
import { useState } from "react";

import type { SlashCommand } from "../lib/host";
import { matchCommands, slashQuery } from "../lib/slash";

const NO_COMMANDS: SlashCommand[] = [];

/**
 * The slash menu's state: open while the box holds just `/name`, until
 * Escape. Arrow keys move, Enter or Tab picks. A command that takes text
 * is completed to `/name ` for it; any other runs at once.
 */
export function useSlashMenu(
  value: string,
  commands: SlashCommand[] = NO_COMMANDS,
  onChange: (value: string) => void,
  onRun: (command: SlashCommand) => void
) {
  const [active, setActive] = useState(0);
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const query = slashQuery(value);
  const items =
    query === null || closedFor === value ? [] : matchCommands(commands, query);
  const current = Math.min(active, items.length - 1);

  const pick = (command: SlashCommand) => {
    setActive(0);
    if (command.takesInput) {
      onChange(`/${command.name} `);
    } else {
      onChange("");
      onRun(command);
    }
  };

  /** Handles the key if the menu is open; true when it did. */
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (items.length === 0 || e.nativeEvent.isComposing) return false;
    const chosen = items[current];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((current + step + items.length) % items.length);
    } else if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
      if (chosen) pick(chosen);
    } else if (e.key === "Escape") {
      setClosedFor(value);
    } else {
      return false;
    }
    e.preventDefault();
    return true;
  };

  return { items, active: current, pick, onKeyDown };
}
