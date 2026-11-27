/**
 * Settings Persistence E2E Tests
 * Tests that settings are saved and persisted correctly
 */

const {
  openOptionsPage,
  waitForReactApp,
  closePageWithCoverage,
} = require("../fixtures/extension");

describe("Settings Persistence", () => {
  let page;

  afterEach(async () => {
    if (page) {
      await closePageWithCoverage(page);
      page = null;
    }
  });

  test("should toggle settings and persist after reload", async () => {
    page = await openOptionsPage();
    await waitForReactApp(page);

    // Get initial state
    const initialState = await page.evaluate(() => {
      const switchEl = document.querySelector('[role="switch"]');
      return (
        switchEl?.getAttribute("aria-checked") === "true" ||
        switchEl?.getAttribute("data-state") === "checked"
      );
    });

    // Toggle
    await page.evaluate(() => {
      document.querySelector('[role="switch"]')?.click();
    });
    await new Promise((r) => setTimeout(r, 500));

    // Verify state changed
    const newState = await page.evaluate(() => {
      const switchEl = document.querySelector('[role="switch"]');
      return (
        switchEl?.getAttribute("aria-checked") === "true" ||
        switchEl?.getAttribute("data-state") === "checked"
      );
    });
    expect(newState).not.toBe(initialState);

    // Reload and verify persistence
    await page.reload();
    await waitForReactApp(page);
    await new Promise((r) => setTimeout(r, 500));

    const persistedState = await page.evaluate(() => {
      const switchEl = document.querySelector('[role="switch"]');
      return (
        switchEl?.getAttribute("aria-checked") === "true" ||
        switchEl?.getAttribute("data-state") === "checked"
      );
    });
    expect(persistedState).toBe(newState);

    // Toggle back for cleanup
    await page.evaluate(() => {
      document.querySelector('[role="switch"]')?.click();
    });
  });

  test("should handle text input settings", async () => {
    page = await openOptionsPage();
    await waitForReactApp(page);

    const textInput = await page.$('input[type="text"], input:not([type]), textarea');

    if (textInput) {
      await textInput.click({ clickCount: 3 });
      await textInput.type("TestValue123", { delay: 50 });

      const value = await page.evaluate((el) => el.value, textInput);
      expect(value).toContain("TestValue123");
    }
  });
});
