import { Context } from "@/context";
import type { Resource } from "@/resources/resource";
import type { Tool } from "@/tools/tool";
import { createWebSocketServer } from "@/ws";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema
} from "@modelcontextprotocol/sdk/types.js";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("mcp:server");
type Options = {
  name: string;
  version: string;
  tools: Tool[];
  resources: Resource[];
};

function notifyProgress(
  server: Server,
  progressToken: string,
  progress: number,
  total?: number,
  message?: string
) {
  server.notification({
    method: "notifications/progress",
    params: {
      progressToken,
      progress,
      total,
      message
    }
  });
}
export async function createServerWithTools(options: Options): Promise<Server> {
  const { name, version, tools, resources } = options;
  const context = new Context();

  await logger.info("Creating MCP server", {
    name,
    version,
    toolsCount: tools.length,
    resourcesCount: resources.length
  });

  const server = new Server(
    { name, version },
    {
      capabilities: {
        tools: {},
        resources: {}
      }
    }
  );
  const enableProgressNotifications =
    process.env.ONPISTE_MCP_ENABLE_PROGRESS_NOTIFICATIONS === "true";

  const wss = await createWebSocketServer();
  wss.on("connection", (websocket) => {
    // Close any existing connections
    if (context.hasWs()) {
      context.ws.close();
    }
    context.ws = websocket;
    logger.info("WebSocket connection established");
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools: tools.map((tool) => tool.schema) };
  });

  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    return { resources: resources.map((resource) => resource.schema) };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const toolName = request.params.name;
    const tool = tools.find((tool) => tool.schema.name === toolName);

    await logger.info("Tool call requested", {
      toolName,
      request,
      arguments: request.params.arguments
    });

    if (!tool) {
      await logger.warn("Tool not found", { toolName });
      return {
        content: [{ type: "text", text: `Tool "${toolName}" not found` }],
        isError: true
      };
    }

    try {
      const startTime = Date.now();

      // Cursor can report "unknown progress token" when long-running timer-based
      // progress notifications get out of sync with request lifecycle. Keep
      // progress notifications opt-in and emit only start/end markers.
      const rawProgressToken = request.params._meta?.progressToken;
      const progressToken =
        rawProgressToken === undefined || rawProgressToken === null
          ? null
          : String(rawProgressToken);
      if (enableProgressNotifications && progressToken) {
        notifyProgress(
          server,
          progressToken,
          0,
          1,
          `Executing tool ${toolName}...`
        );
      }

      const result = await tool.handle(context, request.params.arguments);

      if (enableProgressNotifications && progressToken) {
        notifyProgress(
          server,
          progressToken,
          1,
          1,
          `Tool ${toolName} execution completed`
        );
      }

      const executionTime = Date.now() - startTime;
      await logger.info("Tool execution completed", {
        toolName,
        executionTime,
        success: !result.isError
      });

      return result;
    } catch (error) {
      await logger.error("Tool execution failed", error, {
        toolName,
        arguments: request.params.arguments
      });

      return {
        content: [{ type: "text", text: String(error) }],
        isError: true
      };
    }
  });

  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const resource = resources.find(
      (resource) => resource.schema.uri === request.params.uri
    );
    if (!resource) {
      return { contents: [] };
    }

    const contents = await resource.read(context, request.params.uri);
    return { contents };
  });

  server.close = async () => {
    await logger.info("Closing MCP server");
    await server.close();
    await wss.close();
    await context.close();
    await logger.info("MCP server closed");
  };

  return server;
}
