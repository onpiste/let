/**
 * Sidepanel E2E Tests
 * Tests basic sidepanel functionality
 */

const {
  openSidepanelWithTargetPage,
  waitForReactApp,
  closeTargetPage,
} = require("../fixtures/extension");
const { getExtensionId } = require("../fixtures/browser");

describe("Sidepanel", () => {
  let page;
  let targetPage;

  afterEach(async () => {
    if (page && !page.isClosed()) {
      await page.close();
      page = null;
    }
    await closeTargetPage();
    targetPage = null;
  });

  test("should load sidepanel page with target page", async () => {
    const result = await openSidepanelWithTargetPage();
    page = result.sidepanel;
    targetPage = result.targetPage;

    // Verify target page is open
    const targetUrl = targetPage.url();
    expect(targetUrl).toContain("example.com");

    // Verify sidepanel loaded
    const title = await page.title();
    expect(title).toBeDefined();

    // Check for React root element
    const rootElement = await page.$("#app-container, #root, [data-reactroot]");
    expect(rootElement).toBeTruthy();
  });

  test("should have React app mounted", async () => {
    const result = await openSidepanelWithTargetPage();
    page = result.sidepanel;
    targetPage = result.targetPage;
    await waitForReactApp(page);

    const pageInfo = await page.evaluate(() => {
      return {
        hasRoot: !!document.getElementById("app-container") || !!document.getElementById("root"),
        bodyChildren: document.body.children.length,
        title: document.title,
      };
    });

    expect(pageInfo.hasRoot).toBe(true);
    expect(pageInfo.bodyChildren).toBeGreaterThan(0);
  });

  test("should have correct extension URL", async () => {
    const result = await openSidepanelWithTargetPage();
    page = result.sidepanel;
    targetPage = result.targetPage;
    const extId = await getExtensionId();

    const url = page.url();
    expect(url).toContain(`chrome-extension://${extId}`);
    expect(url).toContain("side-panel/index.html");
  });

  test("should have target page content accessible", async () => {
    const result = await openSidepanelWithTargetPage("https://example.com");
    page = result.sidepanel;
    targetPage = result.targetPage;

    // Verify target page has content
    const targetContent = await targetPage.evaluate(() => {
      return {
        title: document.title,
        hasBody: !!document.body,
        bodyText: document.body.innerText.substring(0, 100),
      };
    });

    expect(targetContent.title).toBeDefined();
    expect(targetContent.hasBody).toBe(true);
    expect(targetContent.bodyText.length).toBeGreaterThan(0);
  });
});
