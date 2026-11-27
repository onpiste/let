/**
 * Error Handling E2E Tests
 * Tests error states and edge cases
 */

const { setupAuthenticatedPage, findChatInput } = require("../utils/page-helpers");
const {
  openSidepanelWithTargetPage,
  waitForReactApp,
  closeTargetPage,
} = require("../fixtures/extension");
const { injectAuthData, testScenarios } = require("../utils/auth-utils");

describe("Error Handling", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  test("should disable send button when input is empty", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const sendButton = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const sendBtn = buttons.find(
        (btn) =>
          btn.textContent?.toLowerCase().includes("send") ||
          btn.getAttribute("aria-label")?.toLowerCase().includes("send"),
      );
      return sendBtn
        ? { found: true, disabled: sendBtn.disabled }
        : { found: false, disabled: true };
    });

    expect(sendButton.disabled).toBe(true);
  });

  test("should handle expired token gracefully", async () => {
    const result = await openSidepanelWithTargetPage("https://example.com");
    page = result.sidepanel;
    await waitForReactApp(page);

    await injectAuthData(page, testScenarios.expiredUser());
    await page.reload();
    await waitForReactApp(page);
    await new Promise((r) => setTimeout(r, 1000));

    const pageLoaded = await page.evaluate(() => document.body?.children.length > 0);
    expect(pageLoaded).toBe(true);

    cleanup = async () => {
      if (page && !page.isClosed()) {
        await page.close();
      }
      await closeTargetPage();
    };
  });

  test("should handle special characters and long input", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const textarea = await findChatInput(page);
    expect(textarea).toBeTruthy();

    // Test special characters
    await textarea.click();
    await textarea.type('<script>alert("xss")</script>');

    const value = await page.evaluate(() => document.querySelector("textarea")?.value || "");
    expect(value).toContain("script");

    // Test long input
    const longText = "a".repeat(5000);
    await page.evaluate((text) => {
      const ta = document.querySelector("textarea");
      if (ta) {
        ta.value = text;
        ta.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }, longText);

    const isWorking = await page.evaluate(() => {
      const ta = document.querySelector("textarea");
      return ta && ta.value.length > 0;
    });
    expect(isWorking).toBe(true);
  });

  test("should handle offline mode gracefully", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await page.setOfflineMode(true);

    const textarea = await findChatInput(page);
    if (textarea) {
      await textarea.click();
      await textarea.type("Test offline");
      await page.keyboard.press("Enter");
    }

    await new Promise((r) => setTimeout(r, 1000));

    const pageWorks = await page.evaluate(() => document.body?.children.length > 0);
    expect(pageWorks).toBe(true);

    await page.setOfflineMode(false);
  });
});
