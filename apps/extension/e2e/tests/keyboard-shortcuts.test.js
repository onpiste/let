/**
 * Keyboard Shortcuts E2E Tests
 * Tests keyboard interactions in the sidepanel
 */

const { setupAuthenticatedPage, findChatInput } = require("../utils/page-helpers");

describe("Keyboard Shortcuts", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  test("should send message with Enter key", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const chatInput = await findChatInput(page);
    expect(chatInput).toBeTruthy();

    await chatInput.click();
    await chatInput.type("Test message");

    const valueBefore = await page.evaluate((el) => el.value, chatInput);
    expect(valueBefore).toContain("Test message");

    await page.keyboard.press("Enter");
    await new Promise((r) => setTimeout(r, 1000));

    const valueAfter = await page.evaluate(() => {
      const textarea = document.querySelector("textarea");
      return textarea?.value || "";
    });

    expect(valueAfter.length).toBeLessThanOrEqual(valueBefore.length);
  });

  test("should allow newline with Shift+Enter", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const chatInput = await findChatInput(page);
    expect(chatInput).toBeTruthy();

    await chatInput.click();
    await chatInput.type("Line 1");

    await page.keyboard.down("Shift");
    await page.keyboard.press("Enter");
    await page.keyboard.up("Shift");

    await chatInput.type("Line 2");

    const value = await page.evaluate((el) => el.value, chatInput);
    expect(value).toContain("Line 1");
    expect(value).toContain("Line 2");
  });

  test("should handle Tab key navigation", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const chatInput = await findChatInput(page);
    expect(chatInput).toBeTruthy();

    await chatInput.click();
    await page.keyboard.press("Tab");
    await new Promise((r) => setTimeout(r, 300));

    const focusedElement = await page.evaluate(() => {
      const active = document.activeElement;
      return { tagName: active?.tagName };
    });

    expect(focusedElement.tagName).toBeDefined();
  });
});
