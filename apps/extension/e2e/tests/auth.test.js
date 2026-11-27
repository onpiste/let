/**
 * Authentication E2E Tests
 * Tests authentication states and user scenarios
 */

const {
  openSidepanelWithTargetPage,
  waitForReactApp,
  closeTargetPage,
} = require("../fixtures/extension");
const { injectAuthData, validateAuthState, testScenarios } = require("../utils/auth-utils");

describe("Authentication", () => {
  let page;
  let _targetPage;

  async function openSidepanelPage() {
    const result = await openSidepanelWithTargetPage("https://example.com");
    page = result.sidepanel;
    _targetPage = result.targetPage;
    return page;
  }

  afterEach(async () => {
    if (page && !page.isClosed()) {
      await page.close();
      page = null;
    }
    await closeTargetPage();
    _targetPage = null;
  });

  describe("Premium User", () => {
    test("should inject premium user auth data", async () => {
      await openSidepanelPage();
      await waitForReactApp(page);

      const authData = testScenarios.premiumUser();
      await injectAuthData(page, authData);

      const authState = await validateAuthState(page);
      expect(authState.hasAuth).toBe(true);
      expect(authState.hasToken).toBe(true);
      expect(authState.planType).toBe("premium");
    });

    test("should persist auth after reload", async () => {
      await openSidepanelPage();
      await waitForReactApp(page);

      const authData = testScenarios.premiumUser();
      await injectAuthData(page, authData);
      await page.reload();
      await waitForReactApp(page);

      const authState = await validateAuthState(page);
      expect(authState.hasAuth).toBe(true);
      expect(authState.userName).toBe("Premium Test User");
    });
  });

  describe("Free User", () => {
    test("should inject free user auth data", async () => {
      await openSidepanelPage();
      await waitForReactApp(page);

      const authData = testScenarios.freeUser();
      await injectAuthData(page, authData);

      const authState = await validateAuthState(page);
      expect(authState.hasAuth).toBe(true);
      expect(authState.planType).toBe("free");
      expect(authState.monthlyCredits).toBe(10);
    });
  });

  describe("Enterprise User", () => {
    test("should inject enterprise user auth data", async () => {
      await openSidepanelPage();
      await waitForReactApp(page);

      const authData = testScenarios.enterpriseUser();
      await injectAuthData(page, authData);

      const authState = await validateAuthState(page);
      expect(authState.hasAuth).toBe(true);
      expect(authState.planType).toBe("enterprise");
      expect(authState.monthlyCredits).toBe(10000);
    });
  });

  describe("Expired User", () => {
    test("should detect expired token", async () => {
      await openSidepanelPage();
      await waitForReactApp(page);

      const authData = testScenarios.expiredUser();
      await injectAuthData(page, authData);

      const authState = await validateAuthState(page);
      expect(authState.hasAuth).toBe(true);
      expect(authState.isTokenValid).toBe(false);
    });
  });
});
