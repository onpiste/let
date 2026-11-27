/**
 * 🤖 Ask Question Feature Test - AI Conversation Test After Login
 */

const puppeteer = require("puppeteer");
const path = require("node:path");
const { injectAuthData, testScenarios } = require("./auth-utils");

/**
 * Test Ask Question functionality
 */
async function testAskQuestion(page, question, options = {}) {
  const { waitForResponse = 30000, expectedResponseKeywords = [] } = options;

  try {
    // Find input box
    const inputSelectors = [
      'input[type="text"]',
      "textarea",
      '[placeholder*="ask"]',
      '[placeholder*="question"]',
      '[placeholder*="message"]',
      '[data-testid*="input"]',
      ".chat-input",
      "#chat-input",
    ];

    let inputElement = null;
    for (const selector of inputSelectors) {
      try {
        inputElement = await page.$(selector);
        if (inputElement) {
          break;
        }
      } catch (_e) {
        // Continue trying next selector
      }
    }

    if (!inputElement) {
      await page.waitForSelector("input, textarea", { timeout: 10000 });
      inputElement = await page.$("input, textarea");
    }

    if (!inputElement) {
      throw new Error("❌ Input box element not found");
    }

    // Clear and input question
    await inputElement.click();
    await page.keyboard.shortcut("Ctrl+A"); // Select all
    await page.keyboard.type(question);

    // Find send button
    const sendButton = await page.evaluate(() => {
      // Find possible send buttons
      const buttons = Array.from(document.querySelectorAll("button"));

      // Find by text content
      const textMatches = buttons.filter((btn) => {
        const text = btn.textContent?.toLowerCase() || "";
        return text.includes("send") || text.includes("ask") || text.includes("submit");
      });

      if (textMatches.length > 0) {
        return true;
      }

      // Find by attributes
      const attrMatches = buttons.filter((btn) => {
        const testId = btn.getAttribute("data-testid") || "";
        const className = btn.className || "";
        return (
          testId.includes("send") ||
          testId.includes("submit") ||
          className.includes("send") ||
          className.includes("submit")
        );
      });

      return attrMatches.length > 0;
    });
    await page.keyboard.press("Enter");

    // Also try clicking if there's a send button
    if (sendButton) {
      await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll("button"));
        const sendBtn = buttons.find((btn) => {
          const text = btn.textContent?.toLowerCase() || "";
          return text.includes("send") || text.includes("ask") || text.includes("submit");
        });
        if (sendBtn) {
          sendBtn.click();
        }
      });
    }

    const startTime = Date.now();
    let responseFound = false;
    let responseText = "";

    // Poll to check for response
    while (Date.now() - startTime < waitForResponse) {
      // Check for new content in the page
      const pageContent = await page.evaluate(() => {
        const body = document.body;
        const textContent = body.textContent || "";

        // Find possible response elements
        const responseElements = [
          ...body.querySelectorAll('[class*="message"]'),
          ...body.querySelectorAll('[class*="response"]'),
          ...body.querySelectorAll('[class*="chat"]'),
          ...body.querySelectorAll('[data-testid*="message"]'),
        ];

        return {
          fullText: textContent,
          responseElements: responseElements.length,
          lastMessages: Array.from(responseElements)
            .slice(-3) // Last 3 messages
            .map((el) => el.textContent?.substring(0, 200)),
        };
      });

      // Check if there's a new response
      if (pageContent.responseElements > 0) {
        responseText = pageContent.lastMessages.join("\n");

        // Check if it contains expected keywords
        if (expectedResponseKeywords.length === 0) {
          responseFound = true;
          break;
        }

        const hasKeywords = expectedResponseKeywords.some((keyword) =>
          responseText.toLowerCase().includes(keyword.toLowerCase()),
        );

        if (hasKeywords) {
          responseFound = true;
          break;
        }
      }

      // Wait for a period and check again
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    const result = {
      success: responseFound,
      question,
      response: responseText,
      responseTime: Date.now() - startTime,
      expectedKeywords: expectedResponseKeywords,
      hasExpectedKeywords:
        expectedResponseKeywords.length === 0 ||
        expectedResponseKeywords.some((keyword) =>
          responseText.toLowerCase().includes(keyword.toLowerCase()),
        ),
    };

    if (responseFound) {
    } else {
    }

    return result;
  } catch (error) {
    console.error("❌ Ask Question test failed:", error.message);
    return {
      success: false,
      question,
      error: error.message,
      responseTime: 0,
    };
  }
}

/**
 * Main test function
 */
async function runAskQuestionTest() {
  let browser;

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

    browser = await puppeteer.launch({
      headless: false, // Show browser to observe interactions
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-web-security",
        "--disable-features=TranslateUI",
      ],
      defaultViewport: { width: 1280, height: 800 },
    });
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Get extension ID
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    if (!extensionTarget) {
      throw new Error("❌ Extension not loaded");
    }

    const extensionId = extensionTarget.url().split("/")[2];

    // Open sidepanel and inject authentication data
    const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;
    const page = await browser.newPage();

    await page.goto(sidepanelUrl);
    await page.waitForSelector("body", { timeout: 15000 });

    // Inject Premium user authentication data
    const authData = testScenarios.premiumUser();
    await injectAuthData(page, authData);
    await page.reload();
    await page.waitForSelector("body", { timeout: 10000 });

    // Wait for page to fully load
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Get current page state
    const _pageState = await page.evaluate(() => {
      return {
        title: document.title,
        bodyText: document.body.textContent?.substring(0, 500),
        inputElements: document.querySelectorAll("input, textarea").length,
        buttonElements: document.querySelectorAll("button").length,
        hasAskButton: Array.from(document.querySelectorAll("button")).some(
          (btn) =>
            btn.textContent.includes("Ask") || btn.getAttribute("data-testid")?.includes("ask"),
        ),
      };
    });

    // Test cases
    const testCases = [
      {
        question: "Hello, can you help me?",
        expectedResponseKeywords: ["hello", "help", "assist"],
        waitForResponse: 20000,
      },
      {
        question: "What is 2+2?",
        expectedResponseKeywords: ["4", "four"],
        waitForResponse: 15000,
      },
      {
        question: "Summarize this page",
        expectedResponseKeywords: ["page", "summary", "content"],
        waitForResponse: 25000,
      },
    ];

    const results = [];

    // Execute test cases
    for (let i = 0; i < testCases.length; i++) {
      const testCase = testCases[i];

      const result = await testAskQuestion(page, testCase.question, testCase);
      results.push(result);

      // Test interval
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // If previous tests failed, may need to adjust strategy
      if (!result.success && i === 0) {
        const _debugInfo = await page.evaluate(() => {
          return {
            allInputs: Array.from(document.querySelectorAll("input, textarea")).map((el) => ({
              tag: el.tagName,
              type: el.type,
              placeholder: el.placeholder,
              className: el.className,
              id: el.id,
            })),
            allButtons: Array.from(document.querySelectorAll("button")).map((el) => ({
              text: el.textContent?.trim(),
              className: el.className,
              id: el.id,
            })),
          };
        });
      }
    }

    let _successCount = 0;
    results.forEach((result, index) => {
      const _status = result.success ? "✅" : "❌";

      if (result.success) {
        _successCount++;
      } else {
      }
    });

    await page.close();
  } catch (error) {
    console.error("❌ Ask Question test failed:", error.message);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// If running this file directly
if (require.main === module) {
  runAskQuestionTest();
}

module.exports = { runAskQuestionTest, testAskQuestion };
