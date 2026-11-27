/**
 * Screenshot E2E Tests
 * Visual debugging tool - captures screenshots of sidepanel in different states
 *
 * NOTE: These are NOT functional tests. They are skipped by default.
 * Run manually with: jest tests/screenshot.test.js --testNamePattern=""
 * Or remove .skip to enable.
 */

const path = require("node:path");
const fs = require("node:fs");
const {
  openSidepanelWithTargetPage,
  waitForReactApp,
  closeTargetPage,
} = require("../fixtures/extension");
const { injectAuthData, testScenarios } = require("../utils/auth-utils");

const screenshotsDir = path.join(__dirname, "../screenshots");

// Ensure screenshots directory exists
if (!fs.existsSync(screenshotsDir)) {
  fs.mkdirSync(screenshotsDir, { recursive: true });
}

describe.skip("Screenshots (Visual Debug Tool)", () => {
  let page;

  async function openSidepanelPage() {
    const result = await openSidepanelWithTargetPage("https://example.com");
    page = result.sidepanel;
    return page;
  }

  afterEach(async () => {
    if (page && !page.isClosed()) {
      await page.close();
      page = null;
    }
    await closeTargetPage();
  });

  async function captureScreenshot(name) {
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `${name}-${timestamp}.png`;
    const filepath = path.join(screenshotsDir, filename);

    await page.setViewport({ width: 400, height: 800 });
    await page.screenshot({ path: filepath, fullPage: true, type: "png" });

    return filepath;
  }

  test("capture all user states", async () => {
    const scenarios = [
      { name: "unauthenticated", auth: null },
      { name: "premium", auth: testScenarios.premiumUser() },
      { name: "free", auth: testScenarios.freeUser() },
      { name: "enterprise", auth: testScenarios.enterpriseUser() },
    ];

    for (const scenario of scenarios) {
      await openSidepanelPage();
      await waitForReactApp(page);

      if (scenario.auth) {
        await injectAuthData(page, scenario.auth);
        await page.reload();
        await waitForReactApp(page);
        await new Promise((r) => setTimeout(r, 1000));
      }

      const filepath = await captureScreenshot(`sidepanel-${scenario.name}`);
      expect(fs.existsSync(filepath)).toBe(true);

      await page.close();
      await closeTargetPage();
    }
  });
});
