/**
 * Mock API Test - Intercept network requests and return fake data
 */

const puppeteer = require("puppeteer");
const path = require("node:path");

// Mock API response data
const mockApiResponses = {
  // User info API
  "/api/trpc/user.getExtensionUserInfo": {
    result: {
      data: {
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
    },
  },
  // Token refresh API
  "/api/auth/extension/refresh-token": {
    success: true,
    token: `refreshed-mock-token-${Date.now()}`,
    tokenExpiry: Date.now() + 24 * 60 * 60 * 1000,
  },
};

async function runMockApiTest() {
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

    // Intercept all requests to onpiste.work
    await page.setRequestInterception(true);

    page.on("request", (request) => {
      const url = request.url();

      // Check if it's an API request that needs to be mocked
      const mockPath = Object.keys(mockApiResponses).find((path) => url.includes(path));

      if (mockPath && (url.includes("onpiste.work") || url.includes("localhost"))) {
        request.respond({
          status: 200,
          contentType: "application/json",
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
          },
          body: JSON.stringify(mockApiResponses[mockPath]),
        });
      } else {
        // Let other requests pass through
        request.continue();
      }
    });

    await page.goto("https://example.com");
    await new Promise((resolve) => setTimeout(resolve, 2000));

    // Inject a basic authentication token (so the extension will try to call API)
    await page.evaluate(() => {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set({
          "extension-auth": {
            token: "mock-token-will-trigger-api-calls",
            tokenExpiry: Date.now() + 24 * 60 * 60 * 1000,
            lastSync: Date.now() - 1000 * 60 * 16, // 16 minutes ago, trigger sync
          },
        });
      }
    });

    // Get extension and open sidepanel
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    const extensionId = extensionTarget.url().split("/")[2];

    const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;
    const sidepanelPage = await browser.newPage();

    // Also set up request interception for sidepanel page
    await sidepanelPage.setRequestInterception(true);
    sidepanelPage.on("request", (request) => {
      const url = request.url();
      const mockPath = Object.keys(mockApiResponses).find((path) => url.includes(path));

      if (mockPath && (url.includes("onpiste.work") || url.includes("localhost"))) {
        request.respond({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(mockApiResponses[mockPath]),
        });
      } else {
        request.continue();
      }
    });

    await sidepanelPage.goto(sidepanelUrl);
    await sidepanelPage.waitForSelector("body", { timeout: 10000 });

    // Wait for API calls and data updates
    await new Promise((resolve) => setTimeout(resolve, 5000));

    // Check authentication state
    const _finalAuthState = await sidepanelPage.evaluate(() => {
      return new Promise((resolve) => {
        if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
          chrome.storage.local.get(["extension-auth"], (result) => {
            resolve(result["extension-auth"]);
          });
        } else {
          resolve(null);
        }
      });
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

runMockApiTest();
