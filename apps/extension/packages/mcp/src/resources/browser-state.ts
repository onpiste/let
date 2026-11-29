import type { Context } from "@/context";
import type { Resource } from "@/resources/resource";
import type { BrowserState } from "@/types";

/**
 * Browser state resource that provides real-time browser information
 * Adapted from the extension's MCP host for WebSocket communication
 */
export class BrowserStateResource implements Resource {
  public readonly schema = {
    uri: "browser://current/state",
    name: "Current Browser State",
    mimeType: "application/json",
    description: "Complete state of the current active page and all tabs"
  };

  /**
   * Read the current browser state via WebSocket
   */
  async read(context: Context, _uri: string) {
    try {
      const browserState = await context.sendSocketMessage(
        "get_browser_state",
        {}
      );

      // Format the browser state for MCP
      const formattedState: BrowserState = {
        currentTab: browserState?.currentTab || null,
        allTabs: browserState?.allTabs || [],
        windowInfo: browserState?.windowInfo || null,
        timestamp: Date.now()
      };

      return [
        {
          uri: this.schema.uri,
          mimeType: this.schema.mimeType,
          text: JSON.stringify(formattedState, null, 2)
        }
      ];
    } catch (error) {
      // Return error state
      const errorState: BrowserState = {
        currentTab: undefined,
        allTabs: [],
        windowInfo: undefined,
        timestamp: Date.now()
      };

      return [
        {
          uri: this.schema.uri,
          mimeType: this.schema.mimeType,
          text: JSON.stringify(
            {
              ...errorState,
              error: error instanceof Error ? error.message : String(error)
            },
            null,
            2
          )
        }
      ];
    }
  }

  /**
   * Notify when browser state changes
   * This could be used for real-time updates if supported by the WebSocket connection
   */
  public notifyStateChange(newState: BrowserState) {
    // In a real implementation, this might trigger MCP resource update notifications
  }
}
