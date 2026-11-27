/**
 * 🤖 Mock AI Ask Question Test - Intercept AI requests and return fake responses
 */

const puppeteer = require("puppeteer");
const path = require("node:path");
const { injectAuthData, testScenarios } = require("./auth-utils");

// Mock AI response data
const mockAIResponses = {
  hello:
    "Hello! I'm here to help you with web automation and any questions you might have. How can I assist you today?",
  "2+2":
    "The answer to 2+2 is 4. This is a basic arithmetic operation where we add two and two together.",
  help: "I'd be happy to help you! I can assist with various tasks like:\n\n• Web automation and browsing\n• Answering questions\n• Summarizing content\n• Research and analysis\n\nWhat specifically would you like help with?",
};

async function testMockAIQuestion(page, question) {
  try {
    // Set up API interception
    await page.setRequestInterception(true);

    let aiRequestMade = false;

    page.on("request", (request) => {
      const url = request.url();

      // Check if it's an AI-related API request
      if (
        url.includes("/api/") &&
        (url.includes("chat") ||
          url.includes("ai") ||
          url.includes("ask") ||
          url.includes("completion") ||
          url.includes("message"))
      ) {
        aiRequestMade = true;

        // Select response based on question content
        let mockResponse = "I'm a mock AI assistant. This is a test response.";
        const questionLower = question.toLowerCase();

        for (const [keyword, response] of Object.entries(mockAIResponses)) {
          if (questionLower.includes(keyword)) {
            mockResponse = response;
            break;
          }
        }

        // Simulate delay
        setTimeout(() => {
          request.respond({
            status: 200,
            contentType: "application/json",
            headers: {
              "Access-Control-Allow-Origin": "*",
              "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
              "Access-Control-Allow-Headers": "Content-Type, Authorization",
            },
            body: JSON.stringify({
              success: true,
              data: {
                response: mockResponse,
                message: mockResponse,
                content: mockResponse,
                text: mockResponse,
                choices: [{ message: { content: mockResponse } }],
              },
            }),
          });
        }, 1000); // 1 second delay to simulate AI thinking
      } else {
        // Let other requests pass through
        request.continue();
      }
    });

    // Find and operate on input box
    const textarea = await page.$('textarea[placeholder="What can I help you with?"]');
    if (!textarea) {
      throw new Error("Chat input box not found");
    }

    // Input question
    await textarea.click();
    await page.keyboard.down("Control");
    await page.keyboard.press("KeyA");
    await page.keyboard.up("Control");
    await textarea.type(question);

    await new Promise((resolve) => setTimeout(resolve, 500));

    // Click send button
    const sendButtonClicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll("button"));
      const sendBtn = buttons.find((btn) => btn.textContent?.trim() === "Send");
      if (sendBtn) {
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
    let responseFound = false;
    let responseText = "";
    const maxWaitTime = 15000;

    while (Date.now() - startTime < maxWaitTime && !responseFound) {
      try {
        // Check page content
        const pageContent = await page.evaluate(() => {
          const body = document.body;
          const textContent = body.textContent || "";

          // Find message containers
          const messageElements = [
            ...body.querySelectorAll('[class*="message"]'),
            ...body.querySelectorAll('[class*="chat"]'),
            ...body.querySelectorAll('[class*="response"]'),
            ...body.querySelectorAll('[class*="conversation"]'),
          ];

          return {
            fullText: textContent,
            messageElements: messageElements.length,
            recentText: textContent.substring(Math.max(0, textContent.length - 1000)),
            hasNewContent: !textContent.includes("No chat history available"),
            bodyLength: textContent.length,
          };
        });

        // Check if there's response content
        if (
          pageContent.hasNewContent &&
          (pageContent.recentText.includes("mock AI") ||
            pageContent.recentText.includes("Hello!") ||
            pageContent.recentText.includes("answer to 2+2") ||
            pageContent.recentText.includes("happy to help") ||
            pageContent.bodyLength > 1000)
        ) {
          // Content significantly increased

          responseFound = true;
          responseText = pageContent.recentText;
          break;
        }

        // Check if there was an API request
        if (aiRequestMade) {
        }

        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (_error) {
        break;
      }
    }

    const responseTime = Date.now() - startTime;

    return {
      success: responseFound,
      question,
      responseText: responseText.substring(0, 300),
      responseTime,
      aiRequestMade,
    };
  } catch (error) {
    console.error("❌ Test failed:", error.message);
    return {
      success: false,
      question,
      error: error.message,
      responseTime: 0,
      aiRequestMade: false,
    };
  }
}

async function runMockAIAskTest() {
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
    await new Promise((resolve) => setTimeout(resolve, 3000));

    // Test cases
    const testCases = ["Hello!", "What is 2+2?", "Help me with something"];

    const results = [];

    for (let i = 0; i < testCases.length; i++) {
      const result = await testMockAIQuestion(page, testCases[i]);
      results.push(result);

      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    let successCount = 0;
    results.forEach((result, index) => {
      const _status = result.success ? "✅" : "❌";

      if (result.success) {
        successCount++;
      } else {
      }
    });

    if (successCount > 0) {
    } else {
    }

    await page.close();
  } catch (error) {
    console.error("❌ Mock AI test failed:", error.message);
    process.exit(1);
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

if (require.main === module) {
  runMockAIAskTest();
}

module.exports = { runMockAIAskTest };
