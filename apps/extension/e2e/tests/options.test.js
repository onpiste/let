/**
 * Options Page E2E Tests
 * Tests the options/settings page functionality
 */

const {
  openOptionsPage,
  waitForReactApp,
  closePageWithCoverage,
} = require("../fixtures/extension");

describe("Options Page", () => {
  let page;

  afterEach(async () => {
    if (page) {
      await closePageWithCoverage(page);
      page = null;
    }
  });

  test("should load options page with navigation tabs", async () => {
    page = await openOptionsPage();
    await waitForReactApp(page);

    const pageInfo = await page.evaluate(() => {
      const nav = document.querySelector("nav");
      const main = document.querySelector("main");
      const tabButtons = document.querySelectorAll("nav button");
      const activeTab = document.querySelector('button[data-active="true"]');

      return {
        hasNav: !!nav,
        hasMain: !!main,
        tabCount: tabButtons.length,
        activeTabText: activeTab?.textContent?.toLowerCase() || "",
      };
    });

    expect(pageInfo.hasNav).toBe(true);
    expect(pageInfo.hasMain).toBe(true);
    expect(pageInfo.tabCount).toBeGreaterThan(0);
    expect(pageInfo.activeTabText).toContain("general");
  });

  test("should switch between tabs via click", async () => {
    page = await openOptionsPage();
    await waitForReactApp(page);

    const tabs = ["mcp", "firewall", "integration", "snippet"];

    for (const tab of tabs) {
      const clicked = await page.evaluate((tabName) => {
        const buttons = Array.from(document.querySelectorAll("nav button"));
        const btn = buttons.find((b) => b.textContent?.toLowerCase().includes(tabName));
        if (btn) {
          btn.click();
          return true;
        }
        return false;
      }, tab);

      if (clicked) {
        await new Promise((r) => setTimeout(r, 300));
        const url = page.url();
        expect(url).toContain(
          `#${tab === "integration" ? "integrations" : tab === "snippet" ? "snippets" : tab}`,
        );
      }
    }
  });

  test("should navigate directly via URL hash", async () => {
    page = await openOptionsPage();
    await waitForReactApp(page);

    await page.goto(`${page.url().split("#")[0]}#firewall`);
    await new Promise((r) => setTimeout(r, 500));

    const activeTab = await page.$('button[data-active="true"]');
    const tabText = await page.evaluate((el) => el.textContent, activeTab);
    expect(tabText.toLowerCase()).toContain("firewall");
  });

  test("should display settings content with toggles", async () => {
    page = await openOptionsPage();
    await waitForReactApp(page);

    const hasSettingsContent = await page.evaluate(() => {
      const main = document.querySelector("main");
      if (!main) {
        return false;
      }
      return !!main.querySelector('[role="switch"], input[type="checkbox"], h2, h3');
    });

    expect(hasSettingsContent).toBe(true);
  });
});
