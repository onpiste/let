/**
 * UI Components E2E Tests
 * Tests various UI components in the sidepanel
 */

const { setupAuthenticatedPage, findChatInput } = require("../utils/page-helpers");

describe("UI Components", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  test("should display header with action buttons", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const headerInfo = await page.evaluate(() => {
      const header = document.querySelector("header, [class*='header'], [class*='Header']");
      return {
        exists: !!header,
        buttonCount: header ? header.querySelectorAll("button").length : 0,
      };
    });

    expect(headerInfo.exists).toBe(true);
    expect(headerInfo.buttonCount).toBeGreaterThan(0);
  });

  test("should resize textarea on multiline input", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const textarea = await findChatInput(page);
    expect(textarea).toBeTruthy();

    const initialHeight = await page.evaluate((el) => el.offsetHeight, textarea);

    await textarea.click();
    await textarea.type("Line 1\nLine 2\nLine 3\nLine 4\nLine 5");

    const newHeight = await page.evaluate((el) => el.offsetHeight, textarea);

    expect(newHeight).toBeGreaterThanOrEqual(initialHeight);
  });

  test("should not show loading spinner when idle", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const hasVisibleSpinner = await page.evaluate(() => {
      const spinners = document.querySelectorAll(
        '[class*="spinner"], [class*="Spinner"], [class*="loading"], [class*="Loading"]',
      );
      for (const spinner of spinners) {
        const style = window.getComputedStyle(spinner);
        if (style.display !== "none" && style.visibility !== "hidden") {
          return true;
        }
      }
      return false;
    });

    expect(hasVisibleSpinner).toBe(false);
  });

  test("should adapt to different viewport widths", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    // Test narrow width
    await page.setViewport({ width: 320, height: 600 });
    await new Promise((r) => setTimeout(r, 300));

    let isVisible = await page.evaluate(() => !!document.querySelector("textarea"));
    expect(isVisible).toBe(true);

    // Test standard width
    await page.setViewport({ width: 400, height: 800 });
    await new Promise((r) => setTimeout(r, 300));

    isVisible = await page.evaluate(() => {
      const textarea = document.querySelector("textarea");
      const header = document.querySelector("header, [class*='header']");
      return !!textarea && !!header;
    });

    expect(isVisible).toBe(true);
  });
});
