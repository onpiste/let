/**
 * Authentication Test Bypassing Login - Directly Inject Authentication Data
 */

const puppeteer = require("puppeteer");
const path = require("node:path");

// Mock user data
const mockAuthData = {
  token: `mock-jwt-token-for-testing-${Date.now()}`,
  tokenExpiry: Date.now() + 24 * 60 * 60 * 1000, // Expires after 24 hours
  userProfile: {
    id: "test-user-123",
    name: "Test User",
    email: "test@example.com",
    image: null,
    planType: "premium",
    usedCredits: 10,
    storageUsed: 1024,
    monthlyCredits: 1000,
    subscriptionStatus: "active",
    planEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  },
  lastSync: Date.now(),
};

async function runAuthenticatedTest() {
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
        "--disable-web-security",
      ],
      defaultViewport: { width: 1280, height: 800 },
    });

    const page = await browser.newPage();

    // Wait for extension to load
    await page.goto("https://example.com");
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Method 1: Directly set Chrome Storage
    await page.evaluate((authData) => {
      // Inject into Chrome extension storage
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          "extension-auth": authData,
        });
      }
    }, mockAuthData);

    // Get extension ID and open sidepanel
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    if (!extensionTarget) {
      throw new Error("❌ Extension not loaded");
    }

    const extensionId = extensionTarget.url().split("/")[2];

    // Open sidepanel
    const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;
    const sidepanelPage = await browser.newPage();
    await sidepanelPage.goto(sidepanelUrl);

    // Wait for page to load
    await sidepanelPage.waitForSelector("body", { timeout: 10000 });

    // Verify if authentication data was correctly injected
    const _authStatus = await sidepanelPage.evaluate(() => {
      return new Promise((resolve) => {
        if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get(["extension-auth"], (result) => {
            resolve({
              hasAuth: !!result["extension-auth"],
              token: `${result["extension-auth"]?.token?.substring(0, 20)}...`,
              userProfile: result["extension-auth"]?.userProfile?.name,
              planType: result["extension-auth"]?.userProfile?.planType,
            });
          });
        } else {
          resolve({ hasAuth: false, error: "Chrome storage not available" });
        }
      });
    });

    // Check if user information is displayed on the page
    const _pageContent = await sidepanelPage.evaluate(() => {
      const body = document.body;
      return {
        textContent: body.textContent || "",
        hasUserElements: !!(
          body.querySelector('[data-testid*="user"]') ||
          body.querySelector(".user-") ||
          body.textContent.includes("Test User") ||
          body.textContent.includes("premium")
        ),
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

runAuthenticatedTest();
