/**
 * Background Script Injection Test - Directly set authentication in extension context
 */

const puppeteer = require("puppeteer");
const path = require("node:path");

async function runBackgroundInjectTest() {
  let browser;

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

    browser = await puppeteer.launch({
      headless: false,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-sandbox",
        "--disable-setuid-sandbox",
      ],
      defaultViewport: { width: 1280, height: 800 },
    });

    // Wait for extension to load
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Find extension's background script
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    if (!extensionTarget) {
      throw new Error("❌ Extension service worker not found");
    }

    const extensionId = extensionTarget.url().split("/")[2];

    // Connect to background script
    const backgroundPage = await extensionTarget.page();
    if (!backgroundPage) {
    }

    // Create a test page to communicate with extension
    const testPage = await browser.newPage();
    await testPage.goto(`chrome-extension://${extensionId}/side-panel/index.html`);

    // Set storage data directly in extension context
    const mockAuthData = {
      token: `injected-mock-token-${Date.now()}`,
      tokenExpiry: Date.now() + 24 * 60 * 60 * 1000,
      userProfile: {
        id: "injected-user-123",
        name: "Injected Test User",
        email: "injected@example.com",
        planType: "premium",
        usedCredits: 5,
        monthlyCredits: 1000,
        subscriptionStatus: "active",
      },
      lastSync: Date.now(),
    };

    await testPage.evaluate((authData) => {
      // Set storage in extension page context
      chrome.storage.local.set({ "extension-auth": authData });

      // If there's a global authentication service, can also call it directly
      if (window.authSyncService) {
        // Simulate successful login
        window.authSyncService.processLoginSuccess(authData.token, authData.tokenExpiry);
      }
    }, mockAuthData);

    // Wait for data to take effect
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Refresh page to ensure data takes effect
    await testPage.reload();
    await testPage.waitForSelector("body", { timeout: 10000 });

    // Verify authentication state
    const _authCheck = await testPage.evaluate(() => {
      return new Promise((resolve) => {
        chrome.storage.local.get(["extension-auth"], (result) => {
          resolve({
            hasAuth: !!result["extension-auth"],
            tokenExists: !!result["extension-auth"]?.token,
            userProfileExists: !!result["extension-auth"]?.userProfile,
            userName: result["extension-auth"]?.userProfile?.name,
            planType: result["extension-auth"]?.userProfile?.planType,
          });
        });
      });
    });

    // Check if page reflects authentication state
    const _pageElements = await testPage.evaluate(() => {
      const body = document.body;
      const textContent = body.textContent || "";

      return {
        bodyText: textContent.substring(0, 500), // First 500 characters
        hasUserName: textContent.includes("Injected Test User"),
        hasPremium: textContent.includes("premium"),
        elementCount: body.querySelectorAll("*").length,
      };
    });

    await testPage.close();
  } catch (error) {
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

runBackgroundInjectTest();
