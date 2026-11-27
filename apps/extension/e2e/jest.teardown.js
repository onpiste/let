/**
 * Jest Global Teardown
 * Closes browser after all tests complete and writes coverage
 */

const { closeBrowser } = require("./fixtures/browser");
const { writeCoverage } = require("./utils/coverage");

module.exports = async () => {
  // Write coverage data before closing browser
  await writeCoverage();
  await closeBrowser();
};
