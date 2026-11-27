/**
 * Browser singleton management for e2e tests
 * Handles browser launch, extension ID retrieval, and cleanup
 */

const puppeteer = require("puppeteer");
const path = require("node:path");

let browser = null;
let extensionId = null;

const EXTENSION_PATH = path.resolve(__dirname, "../../dist");

const LAUNCH_OPTIONS = {
  headless: false,
  args: [
    `--disable-extensions-except=${EXTENSION_PATH}`,
    `--load-extension=${EXTENSION_PATH}`,
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-web-security",
    "--allow-running-insecure-content",
  ],
  defaultViewport: { width: 1280, height: 800 },
};

/**
 * Launch browser with extension loaded (singleton)
 */
async function launchBrowser() {
  if (browser) {
    return browser;
  }

  browser = await puppeteer.launch(LAUNCH_OPTIONS);

  // Wait for extension to load
  await new Promise((resolve) => setTimeout(resolve, 2000));

  return browser;
}

/**
 * Get the extension ID from service worker target
 */
async function getExtensionId() {
  if (extensionId) {
    return extensionId;
  }

  if (!browser) {
    throw new Error("Browser not launched. Call launchBrowser() first.");
  }

  const targets = await browser.targets();
  const extensionTarget = targets.find(
    (target) => target.type() === "service_worker" && target.url().includes("chrome-extension://"),
  );

  if (!extensionTarget) {
    throw new Error("Extension service worker not found. Make sure extension is built.");
  }

  extensionId = extensionTarget.url().split("/")[2];
  return extensionId;
}

/**
 * Get the current browser instance
 */
function getBrowser() {
  if (!browser) {
    throw new Error("Browser not launched. Call launchBrowser() first.");
  }
  return browser;
}

/**
 * Close browser and reset state
 */
async function closeBrowser() {
  if (browser) {
    await browser.close();
    browser = null;
    extensionId = null;
  }
}

/**
 * Check if browser is running
 */
function isBrowserRunning() {
  return browser !== null;
}

module.exports = {
  launchBrowser,
  getExtensionId,
  getBrowser,
  closeBrowser,
  isBrowserRunning,
  EXTENSION_PATH,
  LAUNCH_OPTIONS,
};
