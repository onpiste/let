/**
 * Shared page helpers for e2e tests
 * Consolidates common setup and interaction patterns
 */

const {
  openSidepanelWithTargetPage,
  waitForReactApp,
  closeTargetPage,
  closePageWithCoverage,
} = require("../fixtures/extension");
const { injectAuthData, testScenarios } = require("./auth-utils");

/**
 * Setup an authenticated sidepanel page with premium user
 * @param {string} url - Target URL to open
 * @param {number} waitTime - Time to wait after setup (ms)
 * @returns {Promise<{page: import('puppeteer').Page, targetPage: import('puppeteer').Page, cleanup: Function}>}
 */
async function setupAuthenticatedPage(url = "https://example.com", waitTime = 2000) {
  const result = await openSidepanelWithTargetPage(url);
  const page = result.sidepanel;
  const targetPage = result.targetPage;
  await waitForReactApp(page);

  const authData = testScenarios.premiumUser();
  await injectAuthData(page, authData);
  await page.reload();
  await waitForReactApp(page);
  await new Promise((r) => setTimeout(r, waitTime));

  const cleanup = async () => {
    if (page && !page.isClosed()) {
      await closePageWithCoverage(page);
    }
    await closeTargetPage();
  };

  return { page, targetPage, cleanup };
}

/**
 * Find chat input textarea with fallback selectors
 * @param {import('puppeteer').Page} page
 * @returns {Promise<import('puppeteer').ElementHandle|null>}
 */
async function findChatInput(page) {
  const selectors = [
    'textarea[placeholder="What can I help you with?"]',
    'textarea[placeholder*="help"]',
    "textarea",
    'input[type="text"]',
  ];

  for (const selector of selectors) {
    const element = await page.$(selector);
    if (element) {
      return element;
    }
  }
  return null;
}

/**
 * Send a message via chat input
 * @param {import('puppeteer').Page} page
 * @param {string} message
 * @returns {Promise<boolean>}
 */
async function sendMessage(page, message) {
  const textarea = await findChatInput(page);
  if (!textarea) {
    throw new Error("Chat input not found");
  }

  await textarea.click();
  await textarea.type(message);
  await new Promise((r) => setTimeout(r, 500));

  const sendClicked = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll("button"));
    const sendBtn = buttons.find((btn) => btn.textContent?.trim() === "Send" && !btn.disabled);
    if (sendBtn) {
      sendBtn.click();
      return true;
    }
    return false;
  });

  if (!sendClicked) {
    await page.keyboard.press("Enter");
  }

  return true;
}

/**
 * Check if an element exists on the page
 * @param {import('puppeteer').Page} page
 * @param {string} selector
 * @returns {Promise<boolean>}
 */
async function elementExists(page, selector) {
  const element = await page.$(selector);
  return element !== null;
}

/**
 * Find button by text content or aria-label
 * @param {import('puppeteer').Page} page
 * @param {string[]} textMatches - Array of text patterns to match
 * @returns {Promise<boolean>} - Whether button was found and clicked
 */
async function clickButtonByText(page, textMatches) {
  return page.evaluate((matches) => {
    const buttons = Array.from(document.querySelectorAll("button"));
    for (const btn of buttons) {
      const text = btn.textContent?.toLowerCase() || "";
      const ariaLabel = btn.getAttribute("aria-label")?.toLowerCase() || "";
      const title = btn.getAttribute("title")?.toLowerCase() || "";
      const html = btn.innerHTML.toLowerCase();

      for (const match of matches) {
        const m = match.toLowerCase();
        if (text.includes(m) || ariaLabel.includes(m) || title.includes(m) || html.includes(m)) {
          btn.click();
          return true;
        }
      }
    }
    return false;
  }, textMatches);
}

/**
 * Check if page contains text
 * @param {import('puppeteer').Page} page
 * @param {string[]} textPatterns
 * @returns {Promise<boolean>}
 */
async function pageContainsText(page, textPatterns) {
  return page.evaluate((patterns) => {
    const text = document.body.textContent?.toLowerCase() || "";
    const html = document.body.innerHTML.toLowerCase();
    return patterns.some((p) => text.includes(p.toLowerCase()) || html.includes(p.toLowerCase()));
  }, textPatterns);
}

/**
 * Wait for element and return it
 * @param {import('puppeteer').Page} page
 * @param {string} selector
 * @param {number} timeout
 * @returns {Promise<import('puppeteer').ElementHandle|null>}
 */
async function waitForElement(page, selector, timeout = 5000) {
  try {
    await page.waitForSelector(selector, { timeout });
    return page.$(selector);
  } catch {
    return null;
  }
}

/**
 * Open mode selector dropdown
 * @param {import('puppeteer').Page} page
 * @returns {Promise<boolean>}
 */
async function openModeSelector(page) {
  return page.evaluate(() => {
    const selectTrigger = document.querySelector('[role="combobox"]');
    if (selectTrigger) {
      selectTrigger.click();
      return true;
    }
    return false;
  });
}

/**
 * Select option from dropdown by text
 * @param {import('puppeteer').Page} page
 * @param {string} optionText
 * @returns {Promise<boolean>}
 */
async function selectDropdownOption(page, optionText) {
  return page.evaluate((text) => {
    const options = document.querySelectorAll('[role="option"]');
    for (const option of options) {
      if (option.textContent?.toLowerCase().includes(text.toLowerCase())) {
        option.click();
        return true;
      }
    }
    return false;
  }, optionText);
}

module.exports = {
  setupAuthenticatedPage,
  findChatInput,
  sendMessage,
  elementExists,
  clickButtonByText,
  pageContainsText,
  waitForElement,
  openModeSelector,
  selectDropdownOption,
};
