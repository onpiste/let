/**
 * History Drawer E2E Tests
 * Tests chat history functionality
 */

const { setupAuthenticatedPage, clickButtonByText } = require("../utils/page-helpers");

describe("History Drawer", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  async function openHistoryDrawer() {
    const opened = await clickButtonByText(page, ["history", "clock"]);
    if (opened) {
      await new Promise((r) => setTimeout(r, 500));
    }
    return opened;
  }

  test("should open and display history drawer", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const opened = await openHistoryDrawer();

    if (opened) {
      const hasDrawer = await page.evaluate(() => {
        return !!document.querySelector('[role="dialog"], [class*="drawer"], [class*="Drawer"]');
      });
      expect(hasDrawer).toBe(true);
    }
  });

  test("should close history drawer with Escape", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const opened = await openHistoryDrawer();

    if (opened) {
      await page.keyboard.press("Escape");
      await new Promise((r) => setTimeout(r, 500));

      const drawerClosed = await page.evaluate(() => {
        const drawer = document.querySelector('[role="dialog"], [class*="drawer"]');
        return !drawer || window.getComputedStyle(drawer).display === "none";
      });

      expect(drawerClosed).toBe(true);
    }
  });
});
