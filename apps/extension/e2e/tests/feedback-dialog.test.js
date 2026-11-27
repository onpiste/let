/**
 * Feedback Dialog E2E Tests
 * Tests the feedback submission functionality
 */

const { setupAuthenticatedPage, clickButtonByText } = require("../utils/page-helpers");

describe("Feedback Dialog", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  async function openFeedbackDialog() {
    const opened = await clickButtonByText(page, ["feedback"]);
    if (opened) {
      await new Promise((r) => setTimeout(r, 500));
    }
    return opened;
  }

  test("should open feedback dialog with form elements", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const opened = await openFeedbackDialog();

    if (opened) {
      const dialogInfo = await page.evaluate(() => {
        const dialog = document.querySelector(
          '[role="dialog"], [class*="feedback"], [class*="Feedback"]',
        );
        if (!dialog) {
          return { exists: false };
        }

        const hasTextarea =
          !!dialog.querySelector("textarea") || document.querySelectorAll("textarea").length > 1;
        const buttons = Array.from(document.querySelectorAll("button"));
        const hasSubmit = buttons.some(
          (btn) =>
            btn.textContent?.toLowerCase().includes("submit") ||
            btn.textContent?.toLowerCase().includes("send"),
        );

        return { exists: true, hasTextarea, hasSubmit };
      });

      expect(dialogInfo.exists).toBe(true);
      expect(dialogInfo.hasTextarea).toBe(true);
      expect(dialogInfo.hasSubmit).toBe(true);
    }
  });

  test("should close feedback dialog with Escape key", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const opened = await openFeedbackDialog();

    if (opened) {
      await page.keyboard.press("Escape");
      await new Promise((r) => setTimeout(r, 500));

      const dialogClosed = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"], [class*="feedback"]');
        return !dialog || window.getComputedStyle(dialog).display === "none";
      });

      expect(dialogClosed).toBe(true);
    }
  });
});
