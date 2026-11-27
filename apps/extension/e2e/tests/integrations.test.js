/**
 * Integrations E2E Tests
 * Tests the Notion and Logseq integration settings
 */

const {
  openOptionsPage,
  waitForReactApp,
  closePageWithCoverage,
} = require("../fixtures/extension");

describe("Integrations Settings", () => {
  let page;

  afterEach(async () => {
    if (page) {
      await closePageWithCoverage(page);
      page = null;
    }
  });

  async function navigateToIntegrationsTab() {
    page = await openOptionsPage();
    await waitForReactApp(page);

    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("nav button"));
      const integrationsBtn = buttons.find((btn) =>
        btn.textContent?.toLowerCase().includes("integration"),
      );
      if (integrationsBtn) {
        integrationsBtn.click();
      }
    });

    await new Promise((r) => setTimeout(r, 500));
    return page;
  }

  test("should display Notion and Logseq integration options", async () => {
    await navigateToIntegrationsTab();

    const integrationInfo = await page.evaluate(() => {
      const text = document.body.textContent?.toLowerCase() || "";
      const buttons = Array.from(document.querySelectorAll("main button"));

      return {
        hasNotion: text.includes("notion"),
        hasLogseq: text.includes("logseq"),
        hasConnectButtons: buttons.some(
          (btn) =>
            btn.textContent?.toLowerCase().includes("connect") ||
            btn.textContent?.toLowerCase().includes("configure"),
        ),
      };
    });

    expect(integrationInfo.hasNotion).toBe(true);
    expect(integrationInfo.hasLogseq).toBe(true);
    expect(integrationInfo.hasConnectButtons).toBe(true);
  });
});
