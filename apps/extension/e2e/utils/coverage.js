/**
 * Coverage utilities for e2e tests
 * Uses puppeteer-to-istanbul to collect and write coverage data
 */

const pti = require("puppeteer-to-istanbul");
const path = require("node:path");
const fs = require("node:fs");

// Store coverage data from all pages
const coverageData = {
  js: [],
  css: [],
};

// Coverage output directory
const COVERAGE_DIR = path.resolve(__dirname, "../.nyc_output");

/**
 * Start JS coverage collection on a page
 * @param {import('puppeteer').Page} page
 */
async function startCoverage(page) {
  try {
    await page.coverage.startJSCoverage({
      resetOnNavigation: false,
      includeRawScriptCoverage: true,
    });
  } catch (error) {
    console.warn("Failed to start JS coverage:", error.message);
  }
}

/**
 * Stop JS coverage collection and store the data
 * @param {import('puppeteer').Page} page
 */
async function stopCoverage(page) {
  try {
    const jsCoverage = await page.coverage.stopJSCoverage();

    // Filter to only include extension code (chrome-extension://)
    const extensionCoverage = jsCoverage.filter(
      (entry) => entry.url.includes("chrome-extension://") && !entry.url.includes("node_modules"),
    );

    if (extensionCoverage.length > 0) {
      coverageData.js.push(...extensionCoverage);
    }
  } catch (error) {
    console.warn("Failed to stop JS coverage:", error.message);
  }
}

/**
 * Write all collected coverage data to disk
 */
async function writeCoverage() {
  if (coverageData.js.length === 0) {
    return;
  }

  // Ensure output directory exists
  if (!fs.existsSync(COVERAGE_DIR)) {
    fs.mkdirSync(COVERAGE_DIR, { recursive: true });
  }

  try {
    // Deduplicate coverage entries by URL
    const uniqueCoverage = [];
    const seenUrls = new Set();

    for (const entry of coverageData.js) {
      if (!seenUrls.has(entry.url)) {
        seenUrls.add(entry.url);
        uniqueCoverage.push(entry);
      }
    }

    // Write coverage using puppeteer-to-istanbul
    pti.write(uniqueCoverage, {
      includeHostname: false,
      storagePath: COVERAGE_DIR,
    });
  } catch (error) {
    console.error("Failed to write coverage:", error.message);
  }
}

/**
 * Clear collected coverage data
 */
function clearCoverage() {
  coverageData.js = [];
  coverageData.css = [];
}

/**
 * Get coverage statistics summary
 */
function getCoverageStats() {
  return {
    jsFiles: coverageData.js.length,
    uniqueUrls: new Set(coverageData.js.map((e) => e.url)).size,
  };
}

module.exports = {
  startCoverage,
  stopCoverage,
  writeCoverage,
  clearCoverage,
  getCoverageStats,
  COVERAGE_DIR,
};
