/**
 * Authentication test utility functions
 */

/**
 * Generate mock user data
 */
function createMockAuthData(options = {}) {
  const defaults = {
    userId: `test-user-${Date.now()}`,
    userName: "Test User",
    email: "test@example.com",
    planType: "premium", // free, premium, enterprise
    usedCredits: 10,
    monthlyCredits: 1000,
    subscriptionStatus: "active", // active, inactive, expired
    tokenValidHours: 24,
  };

  const config = { ...defaults, ...options };

  return {
    token: `mock-jwt-token-${config.userId}-${Date.now()}`,
    tokenExpiry: Date.now() + config.tokenValidHours * 60 * 60 * 1000,
    userProfile: {
      id: config.userId,
      name: config.userName,
      email: config.email,
      image: null,
      planType: config.planType,
      usedCredits: config.usedCredits,
      storageUsed: 1024 * (Math.random() * 100 + 1), // Random storage usage
      monthlyCredits: config.monthlyCredits,
      subscriptionStatus: config.subscriptionStatus,
      planEndDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    },
    lastSync: Date.now(),
  };
}

/**
 * Inject authentication data into Chrome Storage in page
 */
async function injectAuthData(page, authData) {
  // Check and wait for Chrome API to be available
  await page.evaluate(() => {
    return new Promise((resolve, reject) => {
      const checkChrome = () => {
        if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
          resolve();
        } else {
          // Chrome API may not be available in non-extension pages
          setTimeout(checkChrome, 100);
        }
      };

      checkChrome();

      // 5 second timeout
      setTimeout(
        () => reject(new Error("Chrome storage API not available in this page context")),
        5000,
      );
    });
  });

  await page.evaluate((data) => {
    chrome.storage.local.set({ "extension-auth": data });
  }, authData);

  // Wait for data write to complete
  await new Promise((resolve) => setTimeout(resolve, 1000));
}

/**
 * Verify authentication state
 */
async function validateAuthState(page) {
  const authStatus = await page.evaluate(() => {
    return new Promise((resolve) => {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(["extension-auth"], (result) => {
          const auth = result["extension-auth"];
          resolve({
            hasAuth: !!auth,
            hasToken: !!auth?.token,
            hasUserProfile: !!auth?.userProfile,
            tokenPreview: `${auth?.token?.substring(0, 30)}...`,
            userName: auth?.userProfile?.name,
            userEmail: auth?.userProfile?.email,
            planType: auth?.userProfile?.planType,
            usedCredits: auth?.userProfile?.usedCredits,
            monthlyCredits: auth?.userProfile?.monthlyCredits,
            subscriptionStatus: auth?.userProfile?.subscriptionStatus,
            tokenExpiry: auth?.tokenExpiry,
            isTokenValid: auth?.tokenExpiry > Date.now(),
          });
        });
      } else {
        resolve({ error: "Chrome storage API not available" });
      }
    });
  });

  return authStatus;
}

/**
 * Check if page displays user information
 */
async function checkPageAuthContent(page, expectedUserName) {
  const pageContent = await page.evaluate((userName) => {
    const body = document.body;
    const textContent = body.textContent || "";

    return {
      textContent: textContent.substring(0, 1000), // First 1000 characters for debugging
      hasUserName: userName ? textContent.includes(userName) : false,
      hasPremiumText: textContent.toLowerCase().includes("premium"),
      hasCreditsText: textContent.toLowerCase().includes("credit"),
      hasLoginButton: !!body.querySelector(
        '[data-testid*="login"], button[class*="login"], .login-btn',
      ),
      hasUserProfile: !!body.querySelector(
        '[data-testid*="user"], [class*="user-profile"], .user-menu',
      ),
      elementCount: body.querySelectorAll("*").length,
      bodyClasses: body.className,
      hasAuthenticatedClass:
        body.className.includes("authenticated") ||
        body.className.includes("logged-in") ||
        document.documentElement.className.includes("authenticated"),
    };
  }, expectedUserName);

  return pageContent;
}

/**
 * Wait for authentication data to take effect
 */
async function waitForAuthEffect(page, maxWaitTime = 5000) {
  const startTime = Date.now();

  while (Date.now() - startTime < maxWaitTime) {
    const authState = await validateAuthState(page);
    if (authState.hasAuth && authState.hasToken && authState.hasUserProfile) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

/**
 * Create test data for different scenarios
 */
const testScenarios = {
  // Standard premium user
  premiumUser: () =>
    createMockAuthData({
      userName: "Premium Test User",
      email: "premium@test.com",
      planType: "premium",
      usedCredits: 50,
      monthlyCredits: 1000,
      subscriptionStatus: "active",
    }),

  // Free user
  freeUser: () =>
    createMockAuthData({
      userName: "Free Test User",
      email: "free@test.com",
      planType: "free",
      usedCredits: 8,
      monthlyCredits: 10,
      subscriptionStatus: "active",
    }),

  // Expired user
  expiredUser: () =>
    createMockAuthData({
      userName: "Expired Test User",
      email: "expired@test.com",
      planType: "premium",
      subscriptionStatus: "expired",
      tokenValidHours: -1, // Expired token
    }),

  // Enterprise user
  enterpriseUser: () =>
    createMockAuthData({
      userName: "Enterprise Test User",
      email: "enterprise@company.com",
      planType: "enterprise",
      usedCredits: 500,
      monthlyCredits: 10000,
      subscriptionStatus: "active",
    }),
};

module.exports = {
  createMockAuthData,
  injectAuthData,
  validateAuthState,
  checkPageAuthContent,
  waitForAuthEffect,
  testScenarios,
};
