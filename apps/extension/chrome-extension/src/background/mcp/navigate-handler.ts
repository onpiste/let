import { createLogger } from "@cot/extension-logger";

import type BrowserContext from "../browser/context.js";
import type { RpcHandler, RpcRequest, RpcResponse } from "./host-manager";

/**
 * Handler for navigate_to RPC method
 * Handles navigation requests from MCP clients
 */
export class NavigateHandler {
  private logger = createLogger("NavigateHandler");

  constructor(private browserContext: BrowserContext) {}

  /**
   * Handle a navigate_to RPC method call
   */
  public handleNavigateTo: RpcHandler = async (
    request: RpcRequest
  ): Promise<RpcResponse> => {
    this.logger.info("=== NAVIGATE HANDLER CALLED ===");
    this.logger.debug("Received navigate_to RPC call:", request);

    try {
      const params = request.params as { url?: string };
      const { url } = params;

      if (!url || typeof url !== "string") {
        const error =
          "Invalid navigate_to request: url is required and must be a string";
        this.logger.error(error);
        return {
          id: request.id,
          error: {
            code: -32602,
            message: error
          }
        };
      }

      this.logger.info("Navigating to URL:", url);
      await this.browserContext.navigateTo(url);

      this.logger.info("Navigation completed successfully");
      return {
        id: request.id,
        result: {
          success: true,
          message: `Successfully navigated to ${url}`,
          url: url
        }
      };
    } catch (error) {
      this.logger.error("Error during navigation:", error);
      return {
        id: request.id,
        error: {
          code: -32603,
          message: error instanceof Error ? error.message : String(error)
        }
      };
    }
  };
}
