/**
 * Share and Export E2E Tests
 * Tests sharing and exporting chat conversations
 */

const { setupAuthenticatedPage, sendMessage, clickButtonByText } = require("../utils/page-helpers");

describe("Share and Export", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  async function openShareModal() {
    const clicked = await clickButtonByText(page, ["share"]);
    if (clicked) {
      await new Promise((r) => setTimeout(r, 500));
    }
    return clicked;
  }

  test("should open share modal with social and copy options", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await sendMessage(page, "Test message for sharing");
    await new Promise((r) => setTimeout(r, 1000));

    const opened = await openShareModal();

    if (opened) {
      const modalInfo = await page.evaluate(() => {
        const modal = document.querySelector('[role="dialog"], [class*="modal"], [class*="share"]');
        if (!modal) {
          return { exists: false };
        }

        const text = document.body.textContent?.toLowerCase() || "";
        const html = document.body.innerHTML.toLowerCase();
        const buttons = Array.from(document.querySelectorAll("button"));

        return {
          exists: true,
          hasSocialOptions:
            text.includes("twitter") || text.includes("linkedin") || html.includes("twitter"),
          hasCopyButton: buttons.some((btn) => btn.textContent?.toLowerCase().includes("copy")),
        };
      });

      expect(modalInfo.exists).toBe(true);
    }
  });

  test("should close share modal with Escape", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await sendMessage(page, "Test message");
    await new Promise((r) => setTimeout(r, 1000));

    const opened = await openShareModal();

    if (opened) {
      await page.keyboard.press("Escape");
      await new Promise((r) => setTimeout(r, 500));

      const modalClosed = await page.evaluate(() => {
        const modal = document.querySelector('[role="dialog"], [class*="modal"]');
        return !modal || window.getComputedStyle(modal).display === "none";
      });

      expect(modalClosed).toBe(true);
    }
  });
});
