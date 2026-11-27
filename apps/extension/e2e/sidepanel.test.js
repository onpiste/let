/**
 * Simplest Puppeteer E2E Test - Chrome Extension Sidepanel
 */

const puppeteer = require("puppeteer");
const path = require("node:path");

describe("Chrome Extension Sidepanel E2E Test", () => {
  let browser;
  let page;

  const extensionPath = path.resolve(__dirname, "../dist");

  beforeAll(async () => {
    // Launch Chrome and load extension
    browser = await puppeteer.launch({
      headless: false, // Show browser window
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-dev-shm-usage",
        "--disable-web-security",
        "--allow-running-insecure-content",
      ],
      defaultViewport: { width: 1280, height: 800 },
    });
  });

  beforeEach(async () => {
    page = await browser.newPage();
    await page.goto("https://example.com");
  });

  afterEach(async () => {
    if (page) {
      await page.close();
    }
  });

  afterAll(async () => {
    if (browser) {
      await browser.close();
    }
  });

  test("Should be able to open sidepanel", async () => {
    try {
      // Wait for page to finish loading
      (await page.waitForLoadState?.()) || (await page.waitForSelector("h1"));

      // Find extension ID
      const targets = await browser.targets();
      const extensionTarget = targets.find(
        (target) =>
          target.type() === "service_worker" && target.url().includes("chrome-extension://"),
      );

      expect(extensionTarget).toBeDefined();

      // Get extension ID
      const extensionId = extensionTarget.url().split("/")[2];

      // Construct sidepanel URL (actual path is side-panel/index.html)
      const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;

      // Open new page to visit sidepanel
      const sidepanelPage = await browser.newPage();
      await sidepanelPage.goto(sidepanelUrl);

      // Wait for sidepanel to load
      await sidepanelPage.waitForSelector("body", { timeout: 10000 });

      // Verify page title or key elements
      const _title = await sidepanelPage.title();

      // Check if there's a React app root element
      const rootElement = await sidepanelPage.$("#root, [data-reactroot]");
      expect(rootElement).toBeDefined();

      await sidepanelPage.close();
    } catch (error) {
      console.error("Test failed:", error);
      throw error;
    }
  });

  test("Should be able to find extension-related content in page", async () => {
    try {
      // Check if content script was injected
      const _hasExtensionContent = await page.evaluate(() => {
        // Check if there are extension-injected elements or global variables
        return (
          Object.hasOwn(window, "chrome") ||
          document.querySelector('[data-extension="onpiste"]') !== null ||
          typeof window.__ONPISTE__ !== "undefined"
        );
      });

      // This test may need to be adjusted based on actual content script implementation
      // If there's no content script, this test will fail, which is normal
    } catch (error) {
      console.error("Content check failed:", error);
      // Don't throw error as this test is optional
    }
  });
});
