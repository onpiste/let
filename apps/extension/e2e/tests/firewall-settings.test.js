/**
 * Firewall Settings E2E Tests
 * Tests the firewall/URL filtering functionality in options page
 */

const {
  openOptionsPage,
  waitForReactApp,
  closePageWithCoverage,
} = require("../fixtures/extension");

describe("Firewall Settings", () => {
  let page;

  afterEach(async () => {
    if (page) {
      await closePageWithCoverage(page);
      page = null;
    }
  });

  async function navigateToFirewallTab() {
    page = await openOptionsPage();
    await waitForReactApp(page);

    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("nav button"));
      const firewallBtn = buttons.find((btn) =>
        btn.textContent?.toLowerCase().includes("firewall"),
      );
      if (firewallBtn) {
        firewallBtn.click();
      }
    });

    await new Promise((r) => setTimeout(r, 500));
    return page;
  }

  test("should display firewall settings with toggle and lists", async () => {
    await navigateToFirewallTab();

    const firewallInfo = await page.evaluate(() => {
      const main = document.querySelector("main");
      const text = document.body.textContent?.toLowerCase() || "";

      return {
        hasToggle: !!main?.querySelector('[role="switch"], input[type="checkbox"]'),
        hasAllowList: text.includes("allow") || text.includes("whitelist"),
        hasDenyList: text.includes("deny") || text.includes("block"),
        hasInput: !!main?.querySelector('input[type="text"], input:not([type])'),
      };
    });

    expect(firewallInfo.hasToggle).toBe(true);
    expect(firewallInfo.hasAllowList).toBe(true);
    expect(firewallInfo.hasInput).toBe(true);
  });

  test("should toggle firewall on/off", async () => {
    await navigateToFirewallTab();

    const initialState = await page.evaluate(() => {
      const toggle = document.querySelector('[role="switch"]');
      return (
        toggle?.getAttribute("aria-checked") === "true" ||
        toggle?.getAttribute("data-state") === "checked"
      );
    });

    await page.evaluate(() => {
      document.querySelector('[role="switch"]')?.click();
    });

    await new Promise((r) => setTimeout(r, 500));

    const newState = await page.evaluate(() => {
      const toggle = document.querySelector('[role="switch"]');
      return (
        toggle?.getAttribute("aria-checked") === "true" ||
        toggle?.getAttribute("data-state") === "checked"
      );
    });

    expect(newState).not.toBe(initialState);

    // Toggle back
    await page.evaluate(() => {
      document.querySelector('[role="switch"]')?.click();
    });
  });
});
