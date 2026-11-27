/**
 * Simplest Puppeteer E2E Test - Run directly (no Jest required)
 */

const puppeteer = require("puppeteer");
const path = require("node:path");

async function runTest() {
  let browser;

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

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

    // Create test page
    const page = await browser.newPage();
    await page.goto("https://example.com");

    // Wait for extension to load
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Find extension ID
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    if (!extensionTarget) {
      throw new Error("❌ Extension service worker not found");
    }

    // Get extension ID
    const extensionId = extensionTarget.url().split("/")[2];

    // Construct sidepanel URL
    const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;

    // Open new page to visit sidepanel
    const sidepanelPage = await browser.newPage();
    await sidepanelPage.goto(sidepanelUrl);

    // Wait for page to load
    await sidepanelPage.waitForSelector("body", { timeout: 10000 });

    // Verify page title
    const _title = await sidepanelPage.title();

    // Check if there's a React app root element
    const rootElement = await sidepanelPage.$("#root, [data-reactroot]");
    if (rootElement) {
    } else {
    }

    // Get page content for verification
    const _bodyContent = await sidepanelPage.evaluate(() => {
      return {
        hasRoot: !!document.getElementById("root"),
        bodyChildren: document.body.children.length,
        title: document.title,
      };
    });

    await sidepanelPage.close();
    await page.close();
  } catch (error) {
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Run test
runTest();
