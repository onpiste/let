/**
 * Extension page utilities for e2e tests
 * Provides helpers to open sidepanel, options page, and other extension pages
 */

const { getBrowser, getExtensionId } = require("./browser");
const { startCoverage, stopCoverage } = require("../utils/coverage");

// Default test URLs for different test scenarios
const TEST_URLS = {
  simple: "https://example.com",
  table: "https://en.wikipedia.org/wiki/List_of_countries_by_population_(United_Nations)",
  form: "https://httpbin.org/forms/post",
  search: "https://www.google.com",
};

// Store reference to target page for cleanup
let currentTargetPage = null;

/**
 * Open the sidepanel page (legacy, without target page)
 * @returns {Promise<import('puppeteer').Page>} The sidepanel page
 */
async function openSidepanel() {
  const browser = getBrowser();
  const extId = await getExtensionId();
  const page = await browser.newPage();

  // Start coverage collection
  await startCoverage(page);

  await page.goto(`chrome-extension://${extId}/side-panel/index.html`);
  await page.waitForSelector("body", { timeout: 10000 });
  return page;
}

/**
 * Open a target web page first, then open the sidepanel
 * This simulates real usage where user has a page open and uses the extension
 * @param {string} targetUrl - URL of the target page to open
 * @returns {Promise<{sidepanel: import('puppeteer').Page, targetPage: import('puppeteer').Page}>}
 */
async function openSidepanelWithTargetPage(targetUrl = TEST_URLS.simple) {
  const browser = getBrowser();
  const extId = await getExtensionId();

  // First, open the target web page
  const targetPage = await browser.newPage();
  await targetPage.goto(targetUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
  await targetPage.waitForSelector("body", { timeout: 10000 });
  currentTargetPage = targetPage;

  // Wait for page to fully load
  await new Promise((resolve) => setTimeout(resolve, 1000));

  // Then open the sidepanel
  const sidepanel = await browser.newPage();

  // Start coverage collection on sidepanel
  await startCoverage(sidepanel);

  await sidepanel.goto(`chrome-extension://${extId}/side-panel/index.html`);
  await sidepanel.waitForSelector("body", { timeout: 10000 });

  return { sidepanel, targetPage };
}

/**
 * Get the current target page
 * @returns {import('puppeteer').Page|null}
 */
function getTargetPage() {
  return currentTargetPage;
}

/**
 * Close the current target page
 */
async function closeTargetPage() {
  if (currentTargetPage && !currentTargetPage.isClosed()) {
    await currentTargetPage.close();
    currentTargetPage = null;
  }
}

/**
 * Close a page and collect its coverage data
 * @param {import('puppeteer').Page} page - The page to close
 */
async function closePageWithCoverage(page) {
  if (page && !page.isClosed()) {
    await stopCoverage(page);
    await page.close();
  }
}

/**
 * Open the options page
 * @returns {Promise<import('puppeteer').Page>} The options page
 */
async function openOptionsPage() {
  const browser = getBrowser();
  const extId = await getExtensionId();
  const page = await browser.newPage();

  // Start coverage collection
  await startCoverage(page);

  await page.goto(`chrome-extension://${extId}/options/index.html`);
  await page.waitForSelector("body", { timeout: 10000 });
  return page;
}

/**
 * Open a regular web page (for testing content scripts)
 * @param {string} url - The URL to navigate to
 * @returns {Promise<import('puppeteer').Page>} The web page
 */
async function openWebPage(url = "https://example.com") {
  const browser = getBrowser();
  const page = await browser.newPage();
  await page.goto(url);
  await page.waitForSelector("body", { timeout: 10000 });
  return page;
}

/**
 * Get the sidepanel URL for the loaded extension
 * @returns {Promise<string>} The sidepanel URL
 */
async function getSidepanelUrl() {
  const extId = await getExtensionId();
  return `chrome-extension://${extId}/side-panel/index.html`;
}

/**
 * Get the options page URL for the loaded extension
 * @returns {Promise<string>} The options page URL
 */
async function getOptionsUrl() {
  const extId = await getExtensionId();
  return `chrome-extension://${extId}/options/index.html`;
}

/**
 * Wait for the React app to be fully loaded
 * @param {import('puppeteer').Page} page - The page to check
 * @param {number} timeout - Timeout in milliseconds
 */
async function waitForReactApp(page, timeout = 10000) {
  await page.waitForSelector("#app-container, #root, [data-reactroot]", { timeout });
  // Additional wait for React to hydrate
  await new Promise((resolve) => setTimeout(resolve, 500));
}

module.exports = {
  openSidepanel,
  openSidepanelWithTargetPage,
  openOptionsPage,
  openWebPage,
  getSidepanelUrl,
  getOptionsUrl,
  waitForReactApp,
  getTargetPage,
  closeTargetPage,
  closePageWithCoverage,
  TEST_URLS,
};
