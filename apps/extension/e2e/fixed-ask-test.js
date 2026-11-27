/**
 * 🤖 Fixed Ask Question Feature Test
 * Optimized based on actual page structure
 */

const puppeteer = require("puppeteer");
const path = require("node:path");
const { injectAuthData, testScenarios } = require("./auth-utils");

async function testAskQuestionFixed(page, question, waitTime = 15000) {
  try {
    // Based on debug info, we know the correct textarea
    const textarea = await page.$('textarea[placeholder="What can I help you with?"]');

    if (!textarea) {
      throw new Error("Chat input box not found");
    }

    // Clear and input question
    await textarea.click();
    await page.keyboard.down("Control");
    await page.keyboard.press("KeyA");
    await page.keyboard.up("Control");
    await textarea.type(question);

    // Wait a moment to ensure input is complete
    await new Promise((resolve) => setTimeout(resolve, 500));

    // Find Send button (based on exact content in debug info)
    const sendButton = await page.evaluateHandle(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      return buttons.find((btn) => btn.textContent?.trim() === "Send");
    });

    if (sendButton?.asElement) {
      await sendButton.asElement().click();
    } else {
      // Backup plan: press Enter key
      await page.keyboard.press("Enter");
    }

    const startTime = Date.now();
    let foundResponse = false;
    let responseContent = "";

    // Poll to check for response
    while (Date.now() - startTime < waitTime && !foundResponse) {
      try {
        // Check page content changes
        const currentContent = await page.evaluate(() => {
          const body = document.body;
          const textContent = body.textContent || "";

          // Find possible message elements
          const messageElements = [
            ...body.querySelectorAll('[class*="message"]'),
            ...body.querySelectorAll('[class*="chat"]'),
            ...body.querySelectorAll('[class*="response"]'),
            ...body.querySelectorAll('div[role="log"]'),
            ...body.querySelectorAll(".conversation *"),
          ];

          return {
            fullText: textContent,
            messageCount: messageElements.length,
            hasNewContent: !textContent.includes("No chat history available"),
            recentText: textContent.substring(Math.max(0, textContent.length - 500)),
          };
        });

        // Check if there's new content
        if (
          currentContent.hasNewContent &&
          currentContent.recentText.toLowerCase().includes(question.toLowerCase().substring(0, 10))
        ) {
          foundResponse = true;
          responseContent = currentContent.recentText;
          break;
        }

        // Check if there's loading state
        const loadingState = await page.evaluate(() => {
          const body = document.body;
          const text = body.textContent?.toLowerCase() || "";
          return {
            isLoading:
              text.includes("loading") || text.includes("thinking") || text.includes("processing"),
            hasTypingIndicator: !!body.querySelector(
              '[class*="typing"], [class*="loading"], .spinner',
            ),
          };
        });

        if (loadingState.isLoading || loadingState.hasTypingIndicator) {
        }

        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (_error) {
        break;
      }
    }

    const responseTime = Date.now() - startTime;

    return {
      success: foundResponse,
      question,
      responseContent,
      responseTime,
      hasResponse: foundResponse,
    };
  } catch (error) {
    console.error("❌ Test execution failed:", error.message);
    return {
      success: false,
      question,
      error: error.message,
      responseTime: 0,
    };
  }
}

async function runFixedAskTest() {
  let browser;

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

    browser = await puppeteer.launch({
      headless: false,
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-web-security",
      ],
      defaultViewport: { width: 1280, height: 800 },
    });

    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Get extension ID and open sidepanel
    const targets = await browser.targets();
    const extensionTarget = targets.find(
      (target) =>
        target.type() === "service_worker" && target.url().includes("chrome-extension://"),
    );

    const extensionId = extensionTarget.url().split("/")[2];

    const page = await browser.newPage();
    const sidepanelUrl = `chrome-extension://${extensionId}/side-panel/index.html`;

    await page.goto(sidepanelUrl);
    await page.waitForSelector("body", { timeout: 15000 });

    // Inject authentication data
    const authData = testScenarios.premiumUser();
    await injectAuthData(page, authData);
    await page.reload();
    await page.waitForSelector("body", { timeout: 10000 });

    // Wait for page to fully load
    await new Promise((resolve) => setTimeout(resolve, 4000));

    // Verify page state
    const pageInfo = await page.evaluate(() => {
      const textarea = document.querySelector('textarea[placeholder="What can I help you with?"]');
      const sendButton = Array.from(document.querySelectorAll("button")).find(
        (btn) => btn.textContent?.trim() === "Send",
      );

      return {
        hasTextarea: !!textarea,
        textareaEnabled: textarea ? !textarea.disabled : false,
        hasSendButton: !!sendButton,
        sendButtonEnabled: sendButton ? !sendButton.disabled : false,
        currentText: document.body.textContent?.substring(0, 200),
      };
    });

    if (!pageInfo.hasTextarea || !pageInfo.hasSendButton) {
      throw new Error("Page missing necessary chat elements");
    }

    // Execute test cases
    const testCases = [
      { question: "Hello!", waitTime: 10000 },
      { question: "What is 2+2?", waitTime: 15000 },
      { question: "Help me", waitTime: 10000 },
    ];

    const results = [];

    for (let i = 0; i < testCases.length; i++) {
      const testCase = testCases[i];

      const result = await testAskQuestionFixed(page, testCase.question, testCase.waitTime);
      results.push(result);

      // Wait for interface to stabilize
      await new Promise((resolve) => setTimeout(resolve, 2000));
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
    console.error("❌ Test failed:", error.message);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

if (require.main === module) {
  runFixedAskTest();
}

module.exports = { runFixedAskTest };
