import { expect, it } from "vitest";

import { settingsPath, settingsSectionFromHash } from "./settings-path";

it("opens the whole page, or one section", () => {
  expect(settingsPath()).toBe("/settings");
  expect(settingsPath("skills")).toBe("/settings#skills");
  expect(settingsSectionFromHash("#skills")).toBe("skills");
  expect(settingsSectionFromHash("")).toBeNull();
  expect(settingsSectionFromHash("#toString")).toBeNull();
});
