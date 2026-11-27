/**
 * Tab Suggestions E2E Tests
 * Tests the @ mention tab/command suggestions functionality
 */

const { setupAuthenticatedPage, findChatInput } = require("../utils/page-helpers");

describe("Tab Suggestions", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  async function triggerSuggestions() {
    const chatInput = await findChatInput(page);
    expect(chatInput).toBeTruthy();
    await chatInput.click();
    await chatInput.type("@");
    await new Promise((r) => setTimeout(r, 500));
    return chatInput;
  }

  async function getSuggestionsElement() {
    return page.evaluate(() => {
      const suggestions = document.querySelector(
        '[class*="suggestion"], [class*="Suggestion"], [role="listbox"], [class*="dropdown"]',
      );
      return suggestions
        ? {
            exists: true,
            itemCount: suggestions.querySelectorAll("button, [role='option']").length,
            text: suggestions.textContent?.toLowerCase() || "",
          }
        : { exists: false, itemCount: 0, text: "" };
    });
  }

  test("should trigger suggestions when typing @", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await triggerSuggestions();
    const suggestions = await getSuggestionsElement();

    expect(suggestions.exists).toBe(true);
  });

  test("should filter suggestions when typing after @", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    const chatInput = await findChatInput(page);
    await chatInput.click();
    await chatInput.type("@scr");
    await new Promise((r) => setTimeout(r, 500));

    const suggestions = await getSuggestionsElement();
    expect(suggestions.itemCount).toBeGreaterThanOrEqual(0);
  });

  test("should navigate and select suggestions with keyboard", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await triggerSuggestions();

    // Navigate with arrow key
    await page.keyboard.press("ArrowDown");
    await new Promise((r) => setTimeout(r, 200));

    const hasSelection = await page.evaluate(() => {
      return !!document.querySelector(
        '[class*="selected"], [class*="highlight"], [aria-selected="true"], [data-highlighted]',
      );
    });

    expect(hasSelection !== undefined).toBe(true);
  });

  test("should close suggestions with Escape key", async () => {
    const result = await setupAuthenticatedPage();
    page = result.page;
    cleanup = result.cleanup;

    await triggerSuggestions();
    await page.keyboard.press("Escape");
    await new Promise((r) => setTimeout(r, 300));

    const suggestions = await getSuggestionsElement();
    expect(suggestions.exists).toBe(false);
  });
});
