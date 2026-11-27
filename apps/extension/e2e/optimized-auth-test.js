/**
 * 🔐 Optimized Chrome Storage Authentication Injection Test - Solution 1
 * Directly inject authentication data into Chrome Storage, bypassing real login flow
 */

const puppeteer = require("puppeteer");
const path = require("node:path");
const {
  injectAuthData,
  validateAuthState,
  checkPageAuthContent,
  waitForAuthEffect,
  testScenarios,
} = require("./auth-utils");

/**
 * Run single test scenario
 */
async function runTestScenario(browser, extensionId, scenario, authData) {
  const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;
  const sidepanelPage = await browser.newPage();

  try {
    // Open sidepanel directly (Chrome API is available in extension pages)
    await sidepanelPage.goto(sidepanelUrl);
    await sidepanelPage.waitForSelector("body", { timeout: 15000 });

    // Inject authentication data in extension page
    await injectAuthData(sidepanelPage, authData);

    // Refresh page to make authentication data take effect
    await sidepanelPage.reload();
    await sidepanelPage.waitForSelector("body", { timeout: 10000 });

    // Wait for authentication data to take effect
    await waitForAuthEffect(sidepanelPage, 5000);

    // Verify authentication state
    const authStatus = await validateAuthState(sidepanelPage);

    // Check page content
    const pageContent = await checkPageAuthContent(sidepanelPage, authData.userProfile.name);

    // Scenario-specific verification
    const scenarioResult = { success: true, details: {} };

    switch (scenario) {
      case "premium user":
        scenarioResult.details.shouldShowPremiumFeatures = pageContent.hasPremiumText;
        scenarioResult.details.shouldHaveHighCredits = authStatus.monthlyCredits >= 1000;
        break;

      case "free user":
        scenarioResult.details.shouldHaveLowCredits = authStatus.monthlyCredits <= 10;
        scenarioResult.details.shouldShowUpgrade = pageContent.textContent
          .toLowerCase()
          .includes("upgrade");
        break;

      case "expired user":
        scenarioResult.details.tokenShouldBeInvalid = !authStatus.isTokenValid;
        scenarioResult.details.shouldShowRenewal =
          pageContent.textContent.toLowerCase().includes("renew") ||
          pageContent.textContent.toLowerCase().includes("expired");
        break;
    }
    return scenarioResult;
  } catch (error) {
    console.error(`❌ Scenario "${scenario}" failed:`, error.message);
    return { success: false, error: error.message };
  } finally {
    await sidepanelPage.close();
  }
}

/**
 * Main test function
 */
async function runOptimizedAuthTest() {
  let browser;
  const results = [];

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

    browser = await puppeteer.launch({
      headless: false, // Set to true for headless operation
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-web-security",
        "--disable-features=TranslateUI", // Disable translation prompts
      ],
      defaultViewport: { width: 1280, height: 800 },
    });
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Get extension ID
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    if (!extensionTarget) {
      throw new Error(
        "❌ Extension not loaded, please ensure dist directory exists and contains extension files",
      );
    }

    const extensionId = extensionTarget.url().split("/")[2];

    // Run different test scenarios
    const scenarios = [
      { name: "premium user", data: testScenarios.premiumUser() },
      { name: "free user", data: testScenarios.freeUser() },
      { name: "enterprise user", data: testScenarios.enterpriseUser() },
      // Note: expired user scenario will cause token to be invalid, may affect subsequent tests
    ];

    for (const scenario of scenarios) {
      const result = await runTestScenario(browser, extensionId, scenario.name, scenario.data);
      results.push({ scenario: scenario.name, ...result });

      // Wait between scenarios
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    let passCount = 0;
    results.forEach((result) => {
      const _status = result.success ? "✅" : "❌";
      if (result.success) {
        passCount++;
      }
      if (result.error) {
      }
    });

    if (passCount === results.length) {
    } else {
    }
  } catch (error) {
    console.error("❌ Test run failed:", error.message);
    console.error("Please check:");
    console.error("  1. Does dist/ directory exist");
    console.error("  2. Are extension files complete");
    console.error("  3. Is Chrome version compatible");
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// If running this file directly
if (require.main === module) {
  runOptimizedAuthTest();
}

module.exports = { runOptimizedAuthTest };
