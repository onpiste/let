import { describe, expect, it } from "vitest";

import {
  applySettingsPatch,
  DEFAULT_SETTINGS,
  settingsChanges,
  toPublicSettings
} from "./settings";

describe("settingsChanges", () => {
  const loaded = toPublicSettings(DEFAULT_SETTINGS);

  it("holds only what was edited", () => {
    expect(settingsChanges(loaded, loaded)).toEqual({});
    expect(settingsChanges(loaded, { ...loaded, language: "中文" })).toEqual({
      language: "中文"
    });
  });

  it("sends provider and model together", () => {
    expect(settingsChanges(loaded, { ...loaded, model: "@cf/x/y" })).toEqual({
      provider: "workers-ai",
      model: "@cf/x/y"
    });
  });

  it("keeps an approval mode picked after a stale form loaded", () => {
    const stored = applySettingsPatch(DEFAULT_SETTINGS, {
      approvalMode: "yolo"
    });
    const patch = settingsChanges(loaded, { ...loaded, assistantName: "Bo" });
    expect(applySettingsPatch(stored, patch)).toMatchObject({
      assistantName: "Bo",
      approvalMode: "yolo"
    });
  });
});
