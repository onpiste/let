/**
 * 📸 Screenshot Test - View sidepanel display under different authentication states
 */

const puppeteer = require("puppeteer");
const path = require("node:path");
const fs = require("node:fs");
const { injectAuthData, testScenarios } = require("./auth-utils");

// Ensure screenshots directory exists
const screenshotsDir = path.join(__dirname, "screenshots");
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir);
}

/**
 * Screenshot test scenario
 */
async function captureScenario(browser, extensionId, scenario, authData) {
  const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;
  const page = await browser.newPage();

  try {
    // Open sidepanel
    await page.goto(sidepanelUrl);
    await page.waitForSelector("body", { timeout: 15000 });

    // If there's authentication data, inject it
    if (authData) {
      await injectAuthData(page, authData);
      await page.reload();
      await page.waitForSelector("body", { timeout: 10000 });

      // Wait for authentication state to take effect
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }

    // Set screenshot dimensions
    await page.setViewport({ width: 400, height: 800 }); // Typical sidepanel size

    // Screenshot filename
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `sidepanel-${scenario.replace(/[^a-zA-Z0-9]/g, "-")}-${timestamp}.png`;
    const filepath = path.join(screenshotsDir, filename);

    // Take full page screenshot
    await page.screenshot({
      path: filepath,
      fullPage: true,
      type: "png",
    });

    // Get basic page information for debugging
    const pageInfo = await page.evaluate(() => {
      const body = document.body;
      return {
        title: document.title,
        bodyText: `${body.textContent?.substring(0, 200)}...`,
        elementCount: body.querySelectorAll("*").length,
        bodyClasses: body.className,
        hasReactRoot: !!document.getElementById("root"),
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
        },
      };
    });

    return { success: true, filepath, pageInfo };
  } catch (error) {
    console.error(`❌ Screenshot failed "${scenario}":`, error.message);
    return { success: false, error: error.message };
  } finally {
    await page.close();
  }
}

/**
 * Main screenshot test function
 */
async function runScreenshotTest() {
  let browser;

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

    browser = await puppeteer.launch({
      headless: false, // Show browser for observation
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-web-security",
        "--disable-features=TranslateUI",
        "--window-size=1280,800",
      ],
      defaultViewport: null, // Use actual window size
    });
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Get extension ID
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    if (!extensionTarget) {
      throw new Error("❌ Extension not loaded");
    }

    const extensionId = extensionTarget.url().split("/")[2];

    // Screenshot scenarios
    const scenarios = [
      { name: "Not logged in", authData: null },
      { name: "Premium user", authData: testScenarios.premiumUser() },
      { name: "Free user", authData: testScenarios.freeUser() },
      { name: "Enterprise user", authData: testScenarios.enterpriseUser() },
      { name: "Expired user", authData: testScenarios.expiredUser() },
    ];

    const results = [];

    for (const scenario of scenarios) {
      const result = await captureScenario(browser, extensionId, scenario.name, scenario.authData);
      results.push({ scenario: scenario.name, ...result });

      // Wait between scenarios
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    let _successCount = 0;
    results.forEach((result) => {
      const _status = result.success ? "✅" : "❌";
      if (result.success) {
        _successCount++;
      }
      if (result.error) {
      }
    });

    // Open screenshots directory
    if (process.platform === "darwin") {
      // macOS
      require("node:child_process").exec(`open "${screenshotsDir}"`);
    } else if (process.platform === "win32") {
      // Windows
      require("node:child_process").exec(`explorer "${screenshotsDir}"`);
    }
  } catch (error) {
    console.error("❌ Screenshot test failed:", error.message);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// If running this file directly
if (require.main === module) {
  runScreenshotTest();
}

module.exports = { runScreenshotTest };
