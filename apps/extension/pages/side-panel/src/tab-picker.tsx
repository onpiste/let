import { useState } from "react";

import type { PickedTab } from "./use-page-ask";

/** Adds another of this window's tabs to the question (onpiste's tab picker). */
export function TabPicker({
  picked,
  onPick
}: {
  picked: PickedTab[];
  onPick: (tab: PickedTab) => void;
}) {
  const [tabs, setTabs] = useState<chrome.tabs.Tab[]>([]);
  // Listed when opened, so it's never stale.
  const load = async () => {
    const all = await chrome.tabs.query({ currentWindow: true });
    setTabs(
      all.filter(
        (t) =>
          !t.active &&
          t.id !== undefined &&
          /^https?:/.test(t.url ?? "") &&
          !picked.some((p) => p.id === t.id)
      )
    );
  };
  return (
    <select
      className="quick-action tab-picker"
      aria-label="Add a tab to the question"
      value=""
      onFocus={() => void load()}
      onMouseDown={() => void load()}
      onChange={(e) => {
        const tab = tabs.find((t) => String(t.id) === e.target.value);
        if (tab?.id !== undefined) {
          onPick({ id: tab.id, title: tab.title ?? tab.url ?? "Tab" });
        }
      }}
    >
      <option value="">+ Add tab</option>
      {tabs.map((t) => (
        <option key={t.id} value={String(t.id)}>
          {t.title ?? t.url}
        </option>
      ))}
    </select>
  );
}
