/**
 * Mode Switching E2E Tests
 * Tests switching between Ask mode and Agent mode
 */

const {
  setupAuthenticatedPage,
  openModeSelector,
  selectDropdownOption,
} = require("../utils/page-helpers");

describe("Mode Switching", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  test("should display mode selector and be in Ask mode by default", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const modeInfo = await page.evaluate(() => {
      const combobox = document.querySelector('[role="combobox"]');
      const text = combobox?.textContent?.toLowerCase() || "";
      const placeholder =
        document.querySelector("textarea")?.getAttribute("placeholder")?.toLowerCase() || "";

      return {
        hasSelector: !!combobox,
        isAskMode: text.includes("ask") || placeholder.includes("help"),
      };
    });

    expect(modeInfo.hasSelector).toBe(true);
    expect(modeInfo.isAskMode).toBe(true);
  });

  test("should switch to Agent mode", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const opened = await openModeSelector(page);
    expect(opened).toBe(true);

    await new Promise((r) => setTimeout(r, 300));
    await selectDropdownOption(page, "agent");
    await new Promise((r) => setTimeout(r, 500));

    const isAgentMode = await page.evaluate(() => {
      const combobox = document.querySelector('[role="combobox"]');
      return combobox?.textContent?.toLowerCase().includes("agent") || false;
    });

    expect(isAgentMode).toBe(true);
  });
});
