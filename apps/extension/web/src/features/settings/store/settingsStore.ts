// src/features/settings/store/settingsStore.ts
import { create } from "zustand";

type SettingsTab = "account" | "usage" | "billing";

interface SettingsState {
  // State
  currentTab: SettingsTab;

  // Actions
  setCurrentTab: (tab: SettingsTab) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  // Initial state
  currentTab: "account",

  // Actions
  setCurrentTab: (tab) => set({ currentTab: tab }),
}));
