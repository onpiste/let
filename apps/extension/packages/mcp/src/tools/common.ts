import { BROWSER_OPERATIONS } from "@/constants/browser-operations";
import {
  CloseTabToolSchema,
  GetStateToolSchema,
  GetTabsToolSchema,
  GetTitleToolSchema,
  GetUrlToolSchema,
  GoBackToolSchema,
  GoForwardToolSchema,
  OpenTabToolSchema,
  PressKeyToolSchema,
  RefreshPageToolSchema,
  ScrollByToolSchema,
  ScrollToPercentToolSchema,
  ScrollToTextToolSchema,
  SendKeysToolSchema,
  SwitchTabToolSchema,
  TypeToolSchema,
  WaitForElementToolSchema,
  WaitToolSchema
} from "@/types/tools";
import { zodToJsonSchema } from "zod-to-json-schema";

import { createLogger } from "@cot/extension-logger";

import type { Tool, ToolFactory } from "./tool";

const logger = createLogger("mcp:tools:common");
export const goBack: ToolFactory = (snapshot) => ({
  schema: {
    name: BROWSER_OPERATIONS.GO_BACK,
    description: "Go back to the previous page",
    inputSchema: zodToJsonSchema(GoBackToolSchema.shape.arguments)
  },
  handle: async (context) => {
    await context.sendSocketMessage(BROWSER_OPERATIONS.GO_BACK, {});
    return {
      content: [
        {
          type: "text",
          text: "Navigated back"
        }
      ]
    };
  }
});

export const goForward: ToolFactory = (snapshot) => ({
  schema: {
    name: BROWSER_OPERATIONS.GO_FORWARD,
    description: "Go forward to the next page",
    inputSchema: zodToJsonSchema(GoForwardToolSchema.shape.arguments)
  },
  handle: async (context) => {
    await context.sendSocketMessage(BROWSER_OPERATIONS.GO_FORWARD, {});
    return {
      content: [
        {
          type: "text",
          text: "Navigated forward"
        }
      ]
    };
  }
});

export const refreshPage: ToolFactory = (snapshot) => ({
  schema: {
    name: BROWSER_OPERATIONS.REFRESH,
    description: "Refresh the current page",
    inputSchema: zodToJsonSchema(RefreshPageToolSchema.shape.arguments)
  },
  handle: async (context) => {
    await context.sendSocketMessage(BROWSER_OPERATIONS.REFRESH, {});
    return {
      content: [
        {
          type: "text",
          text: "Page refreshed"
        }
      ]
    };
  }
});

export const wait: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.WAIT,
    description: "Wait for a specified time in seconds",
    inputSchema: zodToJsonSchema(WaitToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { time } = WaitToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.WAIT, { time });
    return {
      content: [
        {
          type: "text",
          text: `Waited for ${time} seconds`
        }
      ]
    };
  }
};

export const pressKey: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.PRESS_KEY,
    description: "Press a key on the keyboard",
    inputSchema: zodToJsonSchema(PressKeyToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { key } = PressKeyToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.PRESS_KEY, { key });
    return {
      content: [
        {
          type: "text",
          text: `Pressed key ${key}`
        }
      ]
    };
  }
};

export const scrollToPercent: ToolFactory = (snapshot) => ({
  schema: {
    name: BROWSER_OPERATIONS.SCROLL_TO_PERCENT,
    description: "Scroll to a percentage of the page or element",
    inputSchema: zodToJsonSchema(ScrollToPercentToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { yPercent, elementRef } =
      ScrollToPercentToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.SCROLL_TO_PERCENT, {
      yPercent,
      elementRef
    });
    return {
      content: [
        {
          type: "text",
          text: `Scrolled to ${yPercent}%${elementRef ? ` of element ${elementRef}` : " of page"}`
        }
      ]
    };
  }
});

export const scrollBy: ToolFactory = (snapshot) => ({
  schema: {
    name: BROWSER_OPERATIONS.SCROLL_BY,
    description: "Scroll by a specified number of pixels",
    inputSchema: zodToJsonSchema(ScrollByToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { y, elementRef } = ScrollByToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.SCROLL_BY, {
      y,
      elementRef
    });
    return {
      content: [
        {
          type: "text",
          text: `Scrolled by ${y} pixels${elementRef ? ` in element ${elementRef}` : ""}`
        }
      ]
    };
  }
});

export const scrollToText: ToolFactory = (snapshot) => ({
  schema: {
    name: BROWSER_OPERATIONS.SCROLL_TO_TEXT,
    description: "Scroll to text on the page",
    inputSchema: zodToJsonSchema(ScrollToTextToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { text, nth } = ScrollToTextToolSchema.shape.arguments.parse(params);
    const result = await context.sendSocketMessage(
      BROWSER_OPERATIONS.SCROLL_TO_TEXT,
      {
        text,
        nth
      }
    );
    return {
      content: [
        {
          type: "text",
          text: result
            ? `Scrolled to text "${text}" (${nth}th occurrence)`
            : `Text "${text}" not found`
        }
      ]
    };
  }
});

export const waitForElement: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.WAIT_FOR_ELEMENT,
    description: "Wait for an element to appear on the page",
    inputSchema: zodToJsonSchema(WaitForElementToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { element, ref, timeout } =
      WaitForElementToolSchema.shape.arguments.parse(params);
    const result = await context.sendSocketMessage(
      BROWSER_OPERATIONS.WAIT_FOR_ELEMENT,
      {
        element,
        ref,
        timeout
      }
    );
    return {
      content: [
        {
          type: "text",
          text: result
            ? `Element "${element}" appeared`
            : `Element "${element}" did not appear within ${timeout}ms`
        }
      ]
    };
  }
};

export const switchTab: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.SWITCH_TAB,
    description: "Switch to a different browser tab",
    inputSchema: zodToJsonSchema(SwitchTabToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { tabId } = SwitchTabToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.SWITCH_TAB, { tabId });
    return {
      content: [
        {
          type: "text",
          text: `Switched to tab ${tabId}`
        }
      ]
    };
  }
};

export const openTab: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.OPEN_TAB,
    description: "Open a new browser tab",
    inputSchema: zodToJsonSchema(OpenTabToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { url } = OpenTabToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.OPEN_TAB, { url });
    return {
      content: [
        {
          type: "text",
          text: `Opened new tab with URL: ${url}`
        }
      ]
    };
  }
};

export const closeTab: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.CLOSE_TAB,
    description: "Close a browser tab",
    inputSchema: zodToJsonSchema(CloseTabToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { tabId } = CloseTabToolSchema.shape.arguments.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.CLOSE_TAB, { tabId });
    return {
      content: [
        {
          type: "text",
          text: `Closed tab ${tabId}`
        }
      ]
    };
  }
};

export const getTabs: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.GET_TABS,
    description: "Get information about all open browser tabs",
    inputSchema: zodToJsonSchema(GetTabsToolSchema.shape.arguments)
  },
  handle: async (context, _params) => {
    const tabs = await context.sendSocketMessage(
      BROWSER_OPERATIONS.GET_TABS,
      {}
    );
    logger.info("tabs", tabs);
    return {
      content: [
        {
          type: "text",
          text: `Found ${tabs.length} tabs:\n${tabs.map((tab: any) => `- Tab ${tab.id}: ${tab.title} (${tab.url})`).join("\n")}`
        }
      ]
    };
  }
};

const getState: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.GET_STATE,
    description: "Get the current browser state including page information",
    inputSchema: zodToJsonSchema(GetStateToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const { useVision, cacheClickableElementsHashes } =
      GetStateToolSchema.shape.arguments.parse(params);
    const state = await context.sendSocketMessage(
      BROWSER_OPERATIONS.GET_STATE,
      {
        useVision,
        cacheClickableElementsHashes
      }
    );
    return {
      content: [
        {
          type: "text",
          text: `Browser state retrieved:\n- URL: ${state.url}\n- Title: ${state.title}\n- Scroll position: ${state.scrollY}/${state.scrollHeight}\n- Tabs: ${state.tabs?.length || 0}`
        }
      ]
    };
  }
};

export const getUrl: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.GET_URL,
    description: "Get the current page URL",
    inputSchema: zodToJsonSchema(GetUrlToolSchema.shape.arguments)
  },
  handle: async (context, _params) => {
    const url = await context.sendSocketMessage(BROWSER_OPERATIONS.GET_URL, {});
    return {
      content: [
        {
          type: "text",
          text: `Current URL: ${url}`
        }
      ]
    };
  }
};

export const getTitle: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.GET_TITLE,
    description: "Get the current page title",
    inputSchema: zodToJsonSchema(GetTitleToolSchema.shape.arguments)
  },
  handle: async (context, _params) => {
    const title = await context.sendSocketMessage(
      BROWSER_OPERATIONS.GET_TITLE,
      {}
    );
    logger.info("title", title);
    return {
      content: [
        {
          type: "text",
          text: `Current page title: ${title}`
        }
      ]
    };
  }
};

export const sendKeys: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.SEND_KEYS,
    description:
      "Send keys to the page (supports key combinations like Control+A)",
    inputSchema: zodToJsonSchema(SendKeysToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const validatedParams = SendKeysToolSchema.parse(params);
    await context.sendSocketMessage(
      BROWSER_OPERATIONS.SEND_KEYS,
      validatedParams
    );
    return {
      content: [
        {
          type: "text",
          text: `Successfully sent keys: ${validatedParams.arguments.keys}`
        }
      ]
    };
  }
};

const type: Tool = {
  schema: {
    name: BROWSER_OPERATIONS.TYPE,
    description: "Type text into editable element",
    inputSchema: zodToJsonSchema(TypeToolSchema.shape.arguments)
  },
  handle: async (context, params) => {
    const validatedParams = TypeToolSchema.parse(params);
    await context.sendSocketMessage(BROWSER_OPERATIONS.TYPE, validatedParams);
    return {
      content: [
        {
          type: "text",
          text: `Successfully typed text: ${validatedParams.arguments.text}`
        }
      ]
    };
  }
};
