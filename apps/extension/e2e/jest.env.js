/**
 * Jest Test Environment Setup
 * Runs in the same process as tests, enabling browser singleton sharing
 */

const {
  launchBrowser,
  closeBrowser,
  getExtensionId,
  isBrowserRunning,
} = require("./fixtures/browser");

// Launch browser before all tests
beforeAll(async () => {
  if (!isBrowserRunning()) {
    await launchBrowser();
  }
  await getExtensionId(); // Pre-fetch extension ID
}, 30000);

// Close browser after all tests complete (success or failure)
afterAll(async () => {
  await closeBrowser();
}, 10000);
