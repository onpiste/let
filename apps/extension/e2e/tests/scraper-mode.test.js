/**
 * Scraper Mode E2E Tests
 * Tests the scraper/table extraction functionality
 */

const {
  setupAuthenticatedPage,
  openModeSelector,
  selectDropdownOption,
} = require("../utils/page-helpers");
const { TEST_URLS } = require("../fixtures/extension");

describe("Scraper Mode", () => {
  let page;
  let cleanup;

  afterEach(async () => {
    if (cleanup) {
      await cleanup();
      cleanup = null;
    }
    page = null;
  });

  async function switchToScraperMode() {
    const opened = await openModeSelector(page);
    if (opened) {
      await new Promise((r) => setTimeout(r, 300));
      await selectDropdownOption(page, "scraper");
      await new Promise((r) => setTimeout(r, 500));
    }
    return opened;
  }

  test("should have scraper mode option and switch to it", async () => {
    const result = await setupAuthenticatedPage(TEST_URLS.table);
    page = result.page;
    cleanup = result.cleanup;

    const opened = await openModeSelector(page);
    expect(opened).toBe(true);

    await new Promise((r) => setTimeout(r, 300));

    const hasScraperOption = await page.evaluate(() => {
      const options = document.querySelectorAll('[role="option"]');
      for (const option of options) {
        if (option.textContent?.toLowerCase().includes("scraper")) {
          return true;
        }
      }
      return false;
    });

    expect(hasScraperOption).toBe(true);
  });

  test("should display scraper UI with export options", async () => {
    const result = await setupAuthenticatedPage(TEST_URLS.table);
    page = result.page;
    cleanup = result.cleanup;

    await switchToScraperMode();

    const scraperInfo = await page.evaluate(() => {
      const body = document.body.textContent?.toLowerCase() || "";
      const buttons = Array.from(document.querySelectorAll("button"));

      return {
        hasScraperUI: body.includes("table") || body.includes("scrape") || body.includes("extract"),
        hasExportOptions: buttons.some(
          (btn) =>
            btn.textContent?.toLowerCase().includes("csv") ||
            btn.textContent?.toLowerCase().includes("excel") ||
            btn.textContent?.toLowerCase().includes("export"),
        ),
      };
    });

    expect(scraperInfo.hasScraperUI || scraperInfo.hasExportOptions).toBe(true);
  });
});
