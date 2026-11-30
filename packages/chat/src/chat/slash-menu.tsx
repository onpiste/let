import type { SlashCommand } from "../lib/host";

/**
 * The commands matching what's typed after `/`, above the message box.
 * The composer drives it from the keyboard (use-slash-menu.ts).
 */
export function SlashMenu({
  items,
  active,
  onPick
}: {
  items: SlashCommand[];
  active: number;
  onPick: (command: SlashCommand) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div className="slash-menu" aria-label="Commands">
      {items.map((c, i) => (
        <button
          key={c.name}
          type="button"
          aria-current={i === active}
          className="slash-item"
          // Keep the focus in the message box.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(c)}
        >
          <span className="slash-name">/{c.name}</span>
          <span className="slash-desc">{c.description}</span>
        </button>
      ))}
    </div>
  );
}
