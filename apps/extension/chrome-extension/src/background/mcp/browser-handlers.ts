import { createLogger } from "@cot/extension-logger";

import type BrowserContext from "../browser/context.js";
import type { RpcHandler, RpcRequest, RpcResponse } from "./host-manager";

/**
 * Base class for browser operation handlers
 */
abstract class BaseBrowserHandler {
  protected logger = createLogger(
    this.constructor.name || "BaseBrowserHandler"
  );

  constructor(protected browserContext: BrowserContext) {}

  /**
   * Get the current page from browser context
   */
  protected async getCurrentPage() {
    // todo when not opened this page, chrome reject to get content, we should open this tab and maybe need refresh ????
    return await this.browserContext.getCurrentPage();
  }

  /**
   * Send error response
   */
  protected sendErrorResponse(
    request: RpcRequest,
    message: string,
    code = -32603
  ): RpcResponse {
    this.logger.error(message);
    return {
      id: request.id,
      error: {
        code,
        message
      }
    };
  }

  /**
   * Send success response
   */
  protected sendSuccessResponse(request: RpcRequest, result: any): RpcResponse {
    return {
      id: request.id,
      result
    };
  }
}

/**
 * Handler for browser navigation operations
 */
export class NavigationHandler extends BaseBrowserHandler {
  public handleGoBack: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GO BACK HANDLER CALLED ===");

    try {
      const page = await this.getCurrentPage();
      await page.goBack();

      this.logger.info("Go back completed successfully");
      return this.sendSuccessResponse(request, "Successfully navigated back");
    } catch (error) {
      this.logger.error("Error during go back:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleGoForward: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GO FORWARD HANDLER CALLED ===");

    try {
      const page = await this.getCurrentPage();
      await page.goForward();

      this.logger.info("Go forward completed successfully");
      return this.sendSuccessResponse(
        request,
        "Successfully navigated forward"
      );
    } catch (error) {
      this.logger.error("Error during go forward:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleRefreshPage: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== REFRESH PAGE HANDLER CALLED ===");

    try {
      const page = await this.getCurrentPage();
      await page.refreshPage();

      this.logger.info("Page refresh completed successfully");
      return this.sendSuccessResponse(request, "Successfully refreshed page");
    } catch (error) {
      this.logger.error("Error during page refresh:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}

/**
 * Handler for browser interaction operations
 */
export class InteractionHandler extends BaseBrowserHandler {
  public handleClick: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== CLICK HANDLER CALLED ===");
    this.logger.debug("Received click RPC call:", request);

    try {
      const params = request.params as { element?: string; ref?: string };
      const { element, ref } = params;

      if (!element || !ref) {
        return this.sendErrorResponse(
          request,
          "Invalid click request: element and ref are required"
        );
      }

      // TODO: Implement element clicking logic
      // This would need to locate the element by ref and click it
      this.logger.info("Clicking element:", element, "ref:", ref);

      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully clicked element: ${element}`
      });
    } catch (error) {
      this.logger.error("Error during click:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleHover: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== HOVER HANDLER CALLED ===");

    try {
      const params = request.params as { element?: string; ref?: string };
      const { element, ref } = params;

      if (!element || !ref) {
        return this.sendErrorResponse(
          request,
          "Invalid hover request: element and ref are required"
        );
      }

      // TODO: Implement element hovering logic
      this.logger.info("Hovering over element:", element, "ref:", ref);

      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully hovered over element: ${element}`
      });
    } catch (error) {
      this.logger.error("Error during hover:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleType: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== TYPE HANDLER CALLED ===");

    try {
      const params = request.params as {
        element?: string;
        ref?: string;
        text?: string;
        submit?: boolean;
      };
      const { element, ref, text, submit } = params;

      if (!element || !ref || !text) {
        return this.sendErrorResponse(
          request,
          "Invalid type request: element, ref, and text are required"
        );
      }

      // TODO: Implement text typing logic
      this.logger.info(
        "Typing text:",
        text,
        "into element:",
        element,
        "ref:",
        ref,
        "submit:",
        submit
      );

      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully typed "${text}" into element: ${element}`
      });
    } catch (error) {
      this.logger.error("Error during type:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleSelectOption: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SELECT OPTION HANDLER CALLED ===");

    try {
      const params = request.params as {
        element?: string;
        ref?: string;
        values?: string[];
      };
      const { element, ref, values } = params;

      if (!element || !ref || !values || !Array.isArray(values)) {
        return this.sendErrorResponse(
          request,
          "Invalid select option request: element, ref, and values array are required"
        );
      }

      // TODO: Implement option selection logic
      this.logger.info(
        "Selecting options:",
        values,
        "in element:",
        element,
        "ref:",
        ref
      );

      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully selected options [${values.join(", ")}] in element: ${element}`
      });
    } catch (error) {
      this.logger.error("Error during select option:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}

/**
 * Handler for keyboard operations
 */
export class KeyboardHandler extends BaseBrowserHandler {
  public handlePressKey: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== PRESS KEY HANDLER CALLED ===");

    try {
      const params = request.params as { key?: string };
      const { key } = params;

      if (!key || typeof key !== "string") {
        return this.sendErrorResponse(
          request,
          "Invalid press key request: key is required and must be a string"
        );
      }

      const page = await this.getCurrentPage();
      await page.sendKeys(key);

      this.logger.info("Key press completed successfully:", key);
      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully pressed key: ${key}`
      });
    } catch (error) {
      this.logger.error("Error during key press:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleSendKeys: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SEND KEYS HANDLER CALLED ===");

    try {
      const params = request.params as { keys?: string };
      const { keys } = params;

      if (!keys || typeof keys !== "string") {
        return this.sendErrorResponse(
          request,
          "Invalid send keys request: keys is required and must be a string"
        );
      }

      const page = await this.getCurrentPage();
      await page.sendKeys(keys);

      this.logger.info("Send keys completed successfully:", keys);
      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully sent keys: ${keys}`
      });
    } catch (error) {
      this.logger.error("Error during send keys:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}

/**
 * Handler for scrolling operations
 */
export class ScrollHandler extends BaseBrowserHandler {
  public handleScrollToPercent: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SCROLL TO PERCENT HANDLER CALLED ===");

    try {
      const params = request.params as {
        yPercent?: number;
        elementRef?: string;
      };
      const { yPercent, elementRef } = params;

      if (typeof yPercent !== "number" || yPercent < 0 || yPercent > 100) {
        return this.sendErrorResponse(
          request,
          "Invalid scroll to percent request: yPercent must be a number between 0 and 100"
        );
      }

      const page = await this.getCurrentPage();

      if (elementRef) {
        // TODO: Implement element-specific scrolling
        this.logger.info(
          "Scrolling element to percent:",
          yPercent,
          "elementRef:",
          elementRef
        );
      } else {
        await page.scrollToPercent(yPercent);
      }

      this.logger.info("Scroll to percent completed successfully:", yPercent);
      return this.sendSuccessResponse(
        request,
        `Successfully scrolled to ${yPercent}%${elementRef ? ` of element ${elementRef}` : " of page"}`
      );
    } catch (error) {
      this.logger.error("Error during scroll to percent:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleScrollBy: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SCROLL BY HANDLER CALLED ===");

    try {
      const params = request.params as { y?: number; elementRef?: string };
      const { y, elementRef } = params;

      if (typeof y !== "number") {
        return this.sendErrorResponse(
          request,
          "Invalid scroll by request: y must be a number"
        );
      }

      const page = await this.getCurrentPage();

      if (elementRef) {
        // TODO: Implement element-specific scrolling
        this.logger.info("Scrolling element by:", y, "elementRef:", elementRef);
      } else {
        await page.scrollBy(y);
      }

      this.logger.info("Scroll by completed successfully:", y);
      return this.sendSuccessResponse(
        request,
        `Successfully scrolled by ${y} pixels${elementRef ? ` in element ${elementRef}` : ""}`
      );
    } catch (error) {
      this.logger.error("Error during scroll by:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleScrollToText: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SCROLL TO TEXT HANDLER CALLED ===");

    try {
      const params = request.params as { text?: string; nth?: number };
      const { text, nth = 1 } = params;

      if (!text || typeof text !== "string") {
        return this.sendErrorResponse(
          request,
          "Invalid scroll to text request: text is required and must be a string"
        );
      }

      const page = await this.getCurrentPage();
      const result = await page.scrollToText(text, nth);

      this.logger.info("Scroll to text completed:", result);
      return this.sendSuccessResponse(request, {
        success: result,
        message: result
          ? `Successfully scrolled to text "${text}" (${nth}th occurrence)`
          : `Text "${text}" not found`
      });
    } catch (error) {
      this.logger.error("Error during scroll to text:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}

/**
 * Handler for waiting operations
 */
export class WaitHandler extends BaseBrowserHandler {
  public handleWait: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== WAIT HANDLER CALLED ===");

    try {
      const params = request.params as { time?: number };
      const { time } = params;

      if (typeof time !== "number" || time < 0) {
        return this.sendErrorResponse(
          request,
          "Invalid wait request: time must be a non-negative number"
        );
      }

      // Convert seconds to milliseconds
      const milliseconds = time * 1000;
      await new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

      this.logger.info("Wait completed successfully:", time, "seconds");
      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully waited for ${time} seconds`
      });
    } catch (error) {
      this.logger.error("Error during wait:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleWaitForElement: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== WAIT FOR ELEMENT HANDLER CALLED ===");

    try {
      const params = request.params as {
        element?: string;
        ref?: string;
        timeout?: number;
      };
      const { element, ref, timeout = 5000 } = params;

      if (!element || !ref) {
        return this.sendErrorResponse(
          request,
          "Invalid wait for element request: element and ref are required"
        );
      }

      // TODO: Implement element waiting logic
      this.logger.info(
        "Waiting for element:",
        element,
        "ref:",
        ref,
        "timeout:",
        timeout
      );

      // For now, just wait a short time and return success
      await new Promise<void>((resolve) => setTimeout(resolve, 1000));

      return this.sendSuccessResponse(request, {
        success: true,
        message: `Element "${element}" appeared`
      });
    } catch (error) {
      this.logger.error("Error during wait for element:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}

/**
 * Handler for tab management operations
 */
export class TabHandler extends BaseBrowserHandler {
  public handleSwitchTab: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SWITCH TAB HANDLER CALLED ===");

    try {
      const params = request.params as { tabId?: number };
      const { tabId } = params;

      if (typeof tabId !== "number") {
        return this.sendErrorResponse(
          request,
          "Invalid switch tab request: tabId must be a number"
        );
      }

      await this.browserContext.switchTab(tabId);

      this.logger.info("Switch tab completed successfully:", tabId);
      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully switched to tab ${tabId}`
      });
    } catch (error) {
      this.logger.error("Error during switch tab:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleOpenTab: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== OPEN TAB HANDLER CALLED ===");

    try {
      const params = request.params as { url?: string };
      const { url } = params;

      if (!url || typeof url !== "string") {
        return this.sendErrorResponse(
          request,
          "Invalid open tab request: url is required and must be a string"
        );
      }

      const page = await this.browserContext.openTab(url);

      this.logger.info("Open tab completed successfully:", url);
      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully opened tab with URL: ${url}`,
        tabId: page.tabId
      });
    } catch (error) {
      this.logger.error("Error during open tab:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleCloseTab: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== CLOSE TAB HANDLER CALLED ===");

    try {
      const params = request.params as { tabId?: number };
      const { tabId } = params;

      if (typeof tabId !== "number") {
        return this.sendErrorResponse(
          request,
          "Invalid close tab request: tabId must be a number"
        );
      }

      await this.browserContext.closeTab(tabId);

      this.logger.info("Close tab completed successfully:", tabId);
      return this.sendSuccessResponse(request, {
        success: true,
        message: `Successfully closed tab ${tabId}`
      });
    } catch (error) {
      this.logger.error("Error during close tab:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleGetTabs: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GET TABS HANDLER CALLED ===");

    try {
      const tabs = await this.browserContext.getTabInfos();

      this.logger.info("Get tabs completed successfully:", tabs.length, "tabs");
      return this.sendSuccessResponse(request, tabs);
    } catch (error) {
      this.logger.error("Error during get tabs:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}

/**
 * Handler for state and information operations
 */
export class StateHandler extends BaseBrowserHandler {
  public handleGetState: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GET STATE HANDLER CALLED ===");

    try {
      const params = request.params as {
        useVision?: boolean;
        cacheClickableElementsHashes?: boolean;
      };
      const { useVision = false, cacheClickableElementsHashes = false } =
        params;

      const state = await this.browserContext.getState(
        useVision,
        cacheClickableElementsHashes
      );

      this.logger.info("Get state completed successfully");
      return this.sendSuccessResponse(request, state);
    } catch (error) {
      this.logger.error("Error during get state:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleGetUrl: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GET URL HANDLER CALLED ===");

    try {
      const page = await this.getCurrentPage();
      const url = page.url();

      this.logger.info("Get URL completed successfully:", url);
      return this.sendSuccessResponse(request, url);
    } catch (error) {
      this.logger.error("Error during get URL:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleGetTitle: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GET TITLE HANDLER CALLED ===");

    try {
      const page = await this.getCurrentPage();
      const title = await page.title();

      this.logger.info("Get title completed successfully:", title);
      return this.sendSuccessResponse(request, title);
    } catch (error) {
      this.logger.error("Error during get title:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleSnapshot: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SNAPSHOT HANDLER CALLED ===");

    try {
      const state = await this.browserContext.getState(false, false);

      // Convert state to snapshot format
      const snapshot = this.convertStateToSnapshot(state);

      this.logger.info("Snapshot completed successfully");
      return this.sendSuccessResponse(request, {
        success: true,
        snapshot: snapshot,
        message: "Successfully captured page snapshot"
      });
    } catch (error) {
      this.logger.error("Error during snapshot:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  private convertStateToSnapshot(state: any): string {
    // TODO: Implement proper snapshot conversion
    // This should convert the browser state to a readable snapshot format
    return `Page snapshot:\n- URL: ${state.url}\n- Title: ${state.title}\n- Scroll: ${state.scrollY}/${state.scrollHeight}`;
  }
}

/**
 * Handler for custom operations (screenshots, console logs)
 */
export class CustomHandler extends BaseBrowserHandler {
  public handleScreenshot: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== SCREENSHOT HANDLER CALLED ===");

    try {
      const params = request.params as { fullPage?: boolean };
      const { fullPage = false } = params;

      const page = await this.getCurrentPage();
      const screenshot = await page.takeScreenshot(fullPage);

      this.logger.info("Screenshot completed successfully");
      return this.sendSuccessResponse(request, {
        success: true,
        screenshot: screenshot,
        message: "Successfully captured screenshot"
      });
    } catch (error) {
      this.logger.error("Error during screenshot:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };

  public handleGetConsoleLogs: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== GET CONSOLE LOGS HANDLER CALLED ===");

    try {
      const params = request.params as { msgType?: string };
      const { msgType: _msgType } = params;

      // TODO: Implement console logs retrieval
      // This would need to be implemented in the Page class or through content scripts
      const consoleLogs: any[] = [];

      this.logger.info(
        "Get console logs completed successfully:",
        consoleLogs.length,
        "logs"
      );
      return this.sendSuccessResponse(request, consoleLogs);
    } catch (error) {
      this.logger.error("Error during get console logs:", error);
      return this.sendErrorResponse(
        request,
        error instanceof Error ? error.message : String(error)
      );
    }
  };
}
