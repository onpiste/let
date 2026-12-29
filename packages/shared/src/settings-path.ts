/**
 * The settings page's address. The panel behind the assistant's avatar opens
 * one section on its own, `/settings#skills`; without one the page shows
 * everything. `SettingsSection` in SettingsView.swift mirrors the sections.
 */

export const SETTINGS_SECTIONS = {
  skills: "Skills",
  knowledge: "Knowledge base",
  apps: "Apps",
  mcp: "Connectors"
} as const;
export type SettingsSection = keyof typeof SETTINGS_SECTIONS;

export function settingsPath(section?: SettingsSection) {
  return section ? `/settings#${section}` : "/settings";
}

/** The section a `location.hash` names, or null for the whole page. */
export function settingsSectionFromHash(hash: string): SettingsSection | null {
  const name = hash.replace(/^#/, "");
  return Object.hasOwn(SETTINGS_SECTIONS, name)
    ? (name as SettingsSection)
    : null;
}
