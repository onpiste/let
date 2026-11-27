/**
 * Jest Global Setup
 * Launches browser with extension before all tests
 */

const { launchBrowser, getExtensionId } = require("./fixtures/browser");
const { clearCoverage } = require("./utils/coverage");

module.exports = async () => {
  // Clear any previous coverage data
  clearCoverage();

  const browser = await launchBrowser();

  // Pre-fetch extension ID to validate extension loaded
  const extensionId = await getExtensionId();

  // Store browser reference for tests
  global.__BROWSER__ = browser;
  global.__EXTENSION_ID__ = extensionId;
};
