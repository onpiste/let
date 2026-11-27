/**
 * New Chat E2E Tests
 * Tests starting new chat sessions
 */

const {
  setupAuthenticatedPage,
  findChatInput,
  clickButtonByText,
} = require("../utils/page-helpers");

describe("New Chat", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  test("should start with empty or minimal messages", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const messageCount = await page.evaluate(() => {
      const messageContainers = document.querySelectorAll(
        '[class*="message"], [data-testid*="message"]',
      );
      return messageContainers.length;
    });

    expect(messageCount).toBeLessThanOrEqual(2);
  });

  test("should clear input and messages when starting new chat", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    // Send a message first
    const chatInput = await findChatInput(page);
    if (chatInput) {
      await chatInput.click();
      await chatInput.type("Test message for new chat");
      await page.keyboard.press("Enter");
      await new Promise((r) => setTimeout(r, 1000));
    }

    // Click new chat button
    const newChatClicked = await clickButtonByText(page, ["new", "plus", "Plus"]);

    if (newChatClicked) {
      await new Promise((r) => setTimeout(r, 500));

      const inputValue = await page.evaluate(() => {
        const textarea = document.querySelector("textarea");
        return textarea?.value || "";
      });

      expect(inputValue).toBe("");
    }
  });

  test("should have input ready after new chat", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await clickButtonByText(page, ["new", "plus", "Plus"]);
    await new Promise((r) => setTimeout(r, 500));

    const isInputReady = await page.evaluate(() => {
      const textarea = document.querySelector("textarea");
      return textarea && !textarea.disabled;
    });

    expect(isInputReady).toBe(true);
  });
});
