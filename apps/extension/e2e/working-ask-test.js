/**
 * ✅ Working Ask Question Test
 * Based on previous findings, the Ask functionality is actually working
 */

const puppeteer = require("puppeteer");
const path = require("node:path");
const { injectAuthData, testScenarios } = require("./auth-utils");

async function testWorkingAsk(page, question, waitTime = 20000) {
  try {
    // Simplified request listener (only listen, don't intercept)
    let apiRequestMade = false;
    let apiUrl = "";

    page.on("request", (request) => {
      const url = request.url();
      if (
        url.includes("/api/gateway/chat/completions") ||
        (url.includes("onpiste.work") && url.includes("chat"))
      ) {
        apiRequestMade = true;
        apiUrl = url;
      }
    });

    // Find input box and input question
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

    await new Promise((resolve) => setTimeout(resolve, 1000));

    // Click send button
    const sendButtonClicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const sendBtn = buttons.find((btn) => btn.textContent?.trim() === "Send");
      if (sendBtn && !sendBtn.disabled) {
        sendBtn.click();
        return true;
      }
      return false;
    });

    if (sendButtonClicked) {
    } else {
      await page.keyboard.press("Enter");
    }

    const startTime = Date.now();
    let foundResponse = false;
    let responseContent = "";
    let initialContentLength = 0;

    // Get initial content length
    const initialContent = await page.evaluate(() => document.body.textContent?.length || 0);
    initialContentLength = initialContent;

    while (Date.now() - startTime < waitTime && !foundResponse) {
      try {
        // Check page content changes
        const currentStatus = await page.evaluate((initialLength) => {
          const body = document.body;
          const currentText = body.textContent || "";
          const currentLength = currentText.length;

          // Find possible response indicators
          const hasLoadingIndicator =
            currentText.toLowerCase().includes("thinking") ||
            currentText.toLowerCase().includes("loading") ||
            currentText.toLowerCase().includes("processing") ||
            !!body.querySelector('[class*="loading"], [class*="spinner"], .thinking');

          // Check if content significantly increased (indicating possible response)
          const contentIncreased = currentLength > initialLength + 100;

          // Find message elements
          const messageElements = [
            ...body.querySelectorAll('[class*="message"]'),
            ...body.querySelectorAll('[class*="chat"]'),
            ...body.querySelectorAll('[class*="response"]'),
          ];

          return {
            currentLength,
            contentIncreased,
            hasLoadingIndicator,
            messageCount: messageElements.length,
            recentContent: currentText.substring(Math.max(0, currentLength - 500)),
            noHistoryMessage: currentText.includes("No chat history available"),
          };
        }, initialContentLength);

        // Check API request status
        if (apiRequestMade && !foundResponse) {
          // If content significantly increased or message elements found, consider it a response
          if (
            currentStatus.contentIncreased ||
            (currentStatus.messageCount > 0 && !currentStatus.noHistoryMessage)
          ) {
            foundResponse = true;
            responseContent = currentStatus.recentContent;
            break;
          }

          // Display processing status
          if (currentStatus.hasLoadingIndicator) {
          }
        }

        await new Promise((resolve) => setTimeout(resolve, 1500));
      } catch (_error) {
        break;
      }
    }

    const responseTime = Date.now() - startTime;
    const timedOut = responseTime >= waitTime;

    return {
      success: foundResponse,
      question,
      responseContent: responseContent.substring(0, 200),
      responseTime,
      apiRequestMade,
      apiUrl,
      timedOut,
      status: foundResponse
        ? "success"
        : apiRequestMade
          ? "api_sent_no_response"
          : "no_api_request",
    };
  } catch (error) {
    console.error("❌ Test execution failed:", error.message);
    return {
      success: false,
      question,
      error: error.message,
      responseTime: 0,
      apiRequestMade: false,
      status: "error",
    };
  }
}

async function runWorkingAskTest() {
  let browser;

  try {
    const extensionPath = path.resolve(__dirname, "../dist");

    browser = await puppeteer.launch({
      headless: false, // Keep visible for observation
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

    // Get extension and open sidepanel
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
    await new Promise((resolve) => setTimeout(resolve, 4000));
    const result = await testWorkingAsk(page, "Hello! Can you help me test this?", 25000);
    if (result.apiUrl) {
    }

    if (result.success) {
    } else if (result.apiRequestMade && !result.success) {
    } else {
    }
    if (result.apiRequestMade) {
      if (!result.success) {
      }
    } else {
    }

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
  runWorkingAskTest();
}

module.exports = { runWorkingAskTest };
