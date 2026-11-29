import { v4 as uuidv4 } from "uuid";
import type { WebSocket } from "ws";

import { createLogger } from "@cot/extension-logger";

const logger = createLogger("mcp:context");

const noConnectionMessage = `No connection to browser extension. In order to proceed, you must first connect a tab by clicking the Browser MCP extension icon in the browser toolbar and clicking the 'Connect' button.`;

interface WebSocketMessage {
  id: string;
  type: string;
  payload: any;
}

export class Context {
  private pendingMessages = new Map<
    string,
    {
      resolve: (value: any) => void;
      reject: (reason: any) => void;
      timeoutId: NodeJS.Timeout;
    }
  >();
  private _ws: WebSocket | undefined;

  get ws(): WebSocket {
    if (!this._ws) {
      throw new Error(noConnectionMessage);
    }
    return this._ws;
  }

  set ws(ws: WebSocket) {
    this._ws = ws;
    // Set up message handling
    this._ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleWebSocketMessage(message);
      } catch (error) {
        logger.error("Error parsing WebSocket message", error, {
          dataLength: data.toString().length,
          dataType: typeof data
        });
      }
    });
  }

  hasWs(): boolean {
    return !!this._ws;
  }

  private handleWebSocketMessage(message: any) {
    // Handle RPC requests (including ping)
    if (message.type === "rpc_request") {
      if (message.method === "ping") {
        logger.debug("Received ping RPC request, sending pong response");
        try {
          this._ws!.send(
            JSON.stringify({
              type: "rpc_response",
              id: message.id,
              result: { pong: true }
            })
          );
        } catch (error) {
          logger.error("Failed to send pong response", error);
        }
        return;
      }
      // For other RPC methods, we don't handle them here
      // They should be handled by the MCP server's request handlers
      return;
    }

    // Handle messages with ID (RPC responses)
    if (message.id && this.pendingMessages.has(message.id)) {
      const pending = this.pendingMessages.get(message.id)!;
      clearTimeout(pending.timeoutId);
      this.pendingMessages.delete(message.id);

      if (message.error) {
        pending.reject(new Error(message.error.message || message.error));
      } else {
        // Handle both regular messages and RPC responses
        pending.resolve(message.payload || message.result || message);
      }
    }
  }

  async sendSocketMessage(
    type: string,
    payload: any,
    options: { timeoutMs?: number } = { timeoutMs: 300000 }
  ) {
    if (!this._ws) {
      throw new Error(noConnectionMessage);
    }

    const id = uuidv4();
    const message: WebSocketMessage = {
      id,
      type,
      payload
    };

    await logger.debug("Sending WebSocket message", {
      id,
      type,
      payloadSize: JSON.stringify(payload).length,
      timeoutMs: options.timeoutMs
    });

    return new Promise<any>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.pendingMessages.delete(id);
        const timeoutError = new Error(
          `WebSocket message timeout: ${type} (${options.timeoutMs}ms)`
        );
        logger.warn("WebSocket message timeout", {
          id,
          type,
          timeoutMs: options.timeoutMs
        });
        reject(timeoutError);
      }, options.timeoutMs || 300000);

      this.pendingMessages.set(id, { resolve, reject, timeoutId });

      try {
        this._ws!.send(JSON.stringify(message));
      } catch (error) {
        clearTimeout(timeoutId);
        this.pendingMessages.delete(id);
        logger.error("Failed to send WebSocket message", error, {
          id,
          type,
          payloadSize: JSON.stringify(payload).length
        });
        reject(error);
      }
    });
  }

  async sendRpcRequest(
    method: string,
    params: any,
    options: { timeoutMs?: number } = { timeoutMs: 30000 }
  ) {
    if (!this._ws) {
      throw new Error(noConnectionMessage);
    }

    const id = uuidv4();
    const message = {
      id,
      type: "rpc_request",
      method,
      params
    };

    // Log RPC request
    await logger.debug("Sending RPC request", {
      id,
      method,
      paramsSize: JSON.stringify(params).length,
      timeoutMs: options.timeoutMs
    });

    return new Promise<any>((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.pendingMessages.delete(id);
        const timeoutError = new Error(
          `RPC request timeout: ${method} (${options.timeoutMs}ms)`
        );
        logger.warn("RPC request timeout", {
          id,
          method,
          timeoutMs: options.timeoutMs
        });
        reject(timeoutError);
      }, options.timeoutMs || 30000);

      this.pendingMessages.set(id, { resolve, reject, timeoutId });

      try {
        this._ws!.send(JSON.stringify(message));
        logger.debug(`Sent RPC request: ${method}`, params);
      } catch (error) {
        clearTimeout(timeoutId);
        this.pendingMessages.delete(id);
        logger.error("Failed to send RPC request", error, {
          id,
          method,
          paramsSize: JSON.stringify(params).length
        });
        reject(error);
      }
    });
  }

  async close() {
    if (!this._ws) {
      return;
    }
    this._ws.close();
  }
}
