/**
 * Custom Commands/Snippets E2E Tests
 * Tests the custom commands management in options page
 */

const {
  openOptionsPage,
  waitForReactApp,
  closePageWithCoverage,
} = require("../fixtures/extension");

describe("Custom Commands", () => {
  let page;

  afterEach(async () => {
    if (page) {
      await closePageWithCoverage(page);
      page = null;
    }
  });

  async function navigateToSnippetsTab() {
    page = await openOptionsPage();
    await waitForReactApp(page);

    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("nav button"));
      const snippetsBtn = buttons.find((btn) => btn.textContent?.toLowerCase().includes("snippet"));
      if (snippetsBtn) {
        snippetsBtn.click();
      }
    });

    await new Promise((r) => setTimeout(r, 500));
    return page;
  }

  async function clickAddButton() {
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("main button"));
      const addBtn = buttons.find(
        (btn) =>
          btn.textContent?.toLowerCase().includes("add") ||
          btn.textContent?.toLowerCase().includes("new") ||
          btn.innerHTML.includes("plus") ||
          btn.innerHTML.includes("Plus"),
      );
      if (addBtn) {
        addBtn.click();
      }
    });
    await new Promise((r) => setTimeout(r, 500));
  }

  test("should display snippets section with add button", async () => {
    await navigateToSnippetsTab();

    const snippetsInfo = await page.evaluate(() => {
      const text = document.body.textContent?.toLowerCase() || "";
      const buttons = Array.from(document.querySelectorAll("main button"));

      return {
        hasSnippetsContent: text.includes("command") || text.includes("snippet"),
        hasAddButton: buttons.some(
          (btn) =>
            btn.textContent?.toLowerCase().includes("add") ||
            btn.textContent?.toLowerCase().includes("new") ||
            btn.innerHTML.includes("plus"),
        ),
      };
    });

    expect(snippetsInfo.hasSnippetsContent).toBe(true);
    expect(snippetsInfo.hasAddButton).toBe(true);
  });

  test("should open add form with input fields and buttons", async () => {
    await navigateToSnippetsTab();
    await clickAddButton();

    const formInfo = await page.evaluate(() => {
      const inputs = document.querySelectorAll("main input");
      const textarea = document.querySelector("main textarea");
      const buttons = Array.from(document.querySelectorAll("main button"));

      return {
        hasNameInput: inputs.length > 0,
        hasTextarea: !!textarea,
        hasSaveButton: buttons.some(
          (btn) =>
            btn.textContent?.toLowerCase().includes("save") ||
            btn.textContent?.toLowerCase().includes("create") ||
            btn.getAttribute("type") === "submit",
        ),
        hasCancelButton: buttons.some((btn) => btn.textContent?.toLowerCase().includes("cancel")),
      };
    });

    expect(formInfo.hasNameInput).toBe(true);
    expect(formInfo.hasTextarea).toBe(true);
    expect(formInfo.hasSaveButton).toBe(true);
  });
});
