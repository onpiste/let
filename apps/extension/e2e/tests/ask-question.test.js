/**
 * Ask Question E2E Tests
 * Tests the chat/ask functionality (typing and sending messages)
 * Note: Enter key sending is tested in keyboard-shortcuts.test.js
 */

const { setupAuthenticatedPage, findChatInput, sendMessage } = require("../utils/page-helpers");

describe("Ask Question", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  test("should type message and send via button", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const chatInput = await findChatInput(page);
    expect(chatInput).toBeTruthy();

    // Type message
    await chatInput.click();
    await chatInput.type("Test message");
    const value = await page.evaluate((el) => el.value, chatInput);
    expect(value).toContain("Test message");

    // Send message
    const messageSent = await sendMessage(page, "Hello, this is a test message");
    expect(messageSent).toBe(true);
  });
});
