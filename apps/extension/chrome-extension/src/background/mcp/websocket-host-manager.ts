/** biome-ignore-all lint/suspicious/noConsole: Console logging is intentional for WebSocket debugging */
import {
  createMcpError,
  McpErrorCode
} from "@cot/extension-shared/lib/errors/mcp-errors";

import type {
  RpcHandler,
  RpcRequest,
  RpcRequestOptions,
  RpcResponse
} from "./host-manager";

/**
 * A function that handles a message and returns a promise
 */
type MessageHandler = (data: any) => Promise<void>;

/**
 * WebSocket-based MCP Host Manager
 * Manages connection to the MCP Host via WebSocket instead of native messaging
 */
export class WebSocketHostManager {
  private ws: WebSocket | null = null;
  private status = {
    isConnected: false,
    startTime: 0,
    version: "",
    runMode: "websocket"
  };
  private rpcMethodHandlers: Map<string, RpcHandler> = new Map();
  private messageHandlers: Map<string, MessageHandler> = new Map();
  private pendingRequests = new Map<
    string,
    {
      resolve: (value: any) => void;
      reject: (reason?: any) => void;
      timeoutId: ReturnType<typeof setTimeout>;
    }
  >();
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 1000; // Start with 1 second
  private maxReconnectDelay = 30000; // Max 30 seconds
  private reconnectTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private heartbeatIntervalId: ReturnType<typeof setInterval> | null = null;

  constructor(private wsUrl = "ws://localhost:19667") {
    this.wsUrl = wsUrl;
  }

  /**
   * Establishes a connection to the MCP Host via WebSocket
   * @returns {Promise<boolean>} Promise that resolves to true if connection was established successfully
   * @throws Will reject with an error if connection fails
   */
  public connect(): Promise<boolean> {
    // Don't reconnect if already connected
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }

    return new Promise((resolve, reject) => {
      try {
        console.debug(`[WebSocketHostManager] Connecting to ${this.wsUrl}`);

        this.ws = new WebSocket(this.wsUrl);

        // Set up connection handlers
        this.ws.onopen = () => {
          console.debug("[WebSocketHostManager] WebSocket connection opened");
          this.status.isConnected = true;
          this.status.startTime = Date.now();
          this.reconnectAttempts = 0;
          this.reconnectDelay = 1000; // Reset delay

          // Start heartbeat
          this.startHeartbeat();

          resolve(true);
        };

        this.ws.onmessage = (event) => {
          try {
            const message = JSON.parse(event.data);
            this.handleMessage(message);
          } catch (error) {
            console.error(
              "[WebSocketHostManager] Error parsing message:",
              error
            );
          }
        };

        this.ws.onclose = (event) => {
          console.debug(
            `[WebSocketHostManager] WebSocket connection closed: ${event.code} ${event.reason}`
          );
          this.status.isConnected = false;
          this.stopHeartbeat();

          // Attempt to reconnect if not a clean close
          if (
            event.code !== 1000 &&
            this.reconnectAttempts < this.maxReconnectAttempts
          ) {
            this.scheduleReconnect();
          }
        };

        this.ws.onerror = (error) => {
          console.error("[WebSocketHostManager] WebSocket error:", error);
          this.status.isConnected = false;
          reject(
            createMcpError(
              McpErrorCode.HOST_NOT_FOUND,
              `WebSocket connection failed: ${error}`,
              {
                originalError: error
              }
            )
          );
        };

        // Set a timeout to verify successful connection
        setTimeout(() => {
          if (!this.status.isConnected) {
            reject(
              createMcpError(
                McpErrorCode.HOST_NOT_FOUND,
                "WebSocket connection timeout",
                {
                  timeout: true
                }
              )
            );
          }
        }, 5000);
      } catch (error) {
        console.error(
          "[WebSocketHostManager] Failed to create WebSocket connection:",
          error
        );
        reject(
          createMcpError(
            McpErrorCode.HOST_NOT_FOUND,
            `Failed to create WebSocket connection: ${error}`,
            {
              originalError: error
            }
          )
        );
      }
    });
  }

  /**
   * Disconnects from the MCP Host
   */
  public disconnect(): void {
    console.debug("[WebSocketHostManager] Disconnecting from MCP Host");

    this.stopHeartbeat();

    if (this.reconnectTimeoutId) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }

    if (this.ws) {
      this.ws.close(1000, "Client disconnecting");
      this.ws = null;
    }

    this.status.isConnected = false;

    // Reject all pending requests
    for (const [, { reject }] of this.pendingRequests) {
      reject(new Error("Connection closed"));
    }
    this.pendingRequests.clear();
  }

  /**
   * Schedules a reconnection attempt
   */
  private scheduleReconnect(): void {
    if (this.reconnectTimeoutId) {
      return; // Already scheduled
    }

    this.reconnectAttempts++;
    const delay = Math.min(
      this.reconnectDelay * 2 ** (this.reconnectAttempts - 1),
      this.maxReconnectDelay
    );

    console.debug(
      `[WebSocketHostManager] Scheduling reconnect attempt ${this.reconnectAttempts} in ${delay}ms`
    );

    this.reconnectTimeoutId = setTimeout(() => {
      this.reconnectTimeoutId = null;
      this.connect().catch((error) => {
        console.error(
          "[WebSocketHostManager] Reconnect attempt failed:",
          error
        );
      });
    }, delay);
  }

  /**
   * Starts heartbeat to keep connection alive
   */
  private startHeartbeat(): void {
    this.stopHeartbeat(); // Clear any existing heartbeat

    this.heartbeatIntervalId = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        console.debug("[WebSocketHostManager] Sending ping message");
        const pingId = this.generateRequestId();
        this.sendMessage({
          type: "rpc_request",
          id: pingId,
          method: "ping",
          params: {}
        });
      }
    }, 30000); // Send ping every 30 seconds
  }

  /**
   * Stops heartbeat
   */
  private stopHeartbeat(): void {
    if (this.heartbeatIntervalId) {
      clearInterval(this.heartbeatIntervalId);
      this.heartbeatIntervalId = null;
    }
  }

  /**
   * Handles incoming messages
   */
  private handleMessage(message: any): void {
    console.info("[WebSocketHostManager] === RECEIVED MESSAGE ===");
    console.debug(
      "[WebSocketHostManager] Received message:",
      JSON.stringify(message, null, 2)
    );
    const { type, ...data } = message;
    console.info(`[WebSocketHostManager] Message type: ${type}`);

    if (type === "rpc_response") {
      console.debug("[WebSocketHostManager] Handling as RPC response");
      this.handleRpcResponse(message);
      return;
    }

    if (type === "rpc_request") {
      console.debug("[WebSocketHostManager] Handling as RPC request");
      this.handleRpcRequest(message);
      return;
    }

    // Check if this is an RPC method call (direct method name as type)
    if (this.rpcMethodHandlers.has(type)) {
      console.debug(
        `[WebSocketHostManager] Handling as direct RPC method call: ${type}`
      );
      // Treat this as an RPC request with the method name as the type
      const rpcRequest = {
        type: "rpc_request",
        method: type,
        id: message.id || this.generateRequestId(),
        params: data.payload || data // Use payload if available, otherwise use data
      };
      this.handleRpcRequest(rpcRequest);
      return;
    }

    // Handle other message types
    const handler = this.messageHandlers.get(type);
    if (handler) {
      console.debug(
        `[WebSocketHostManager] Handling as message handler: ${type}`
      );
      handler(data).catch((error) => {
        console.error(
          `[WebSocketHostManager] Error in message handler for ${type}:`,
          error
        );
      });
    } else {
      console.debug(
        `[WebSocketHostManager] No handler for message type: ${type}`
      );
    }
  }

  /**
   * Handles RPC responses
   */
  private handleRpcResponse(message: any): void {
    const { id, result, error } = message;
    const pendingRequest = this.pendingRequests.get(id);

    if (!pendingRequest) {
      console.warn(
        `[WebSocketHostManager] No pending request found for RPC response ID: ${id}`
      );
      return;
    }

    clearTimeout(pendingRequest.timeoutId);
    this.pendingRequests.delete(id);

    if (error) {
      pendingRequest.reject(error);
    } else {
      pendingRequest.resolve(result || {});
    }
  }

  /**
   * Handles incoming RPC requests
   */
  private handleRpcRequest(message: any): void {
    const { method, id } = message;
    console.info(`[WebSocketHostManager] === HANDLING RPC REQUEST ===`);
    console.debug(
      `[WebSocketHostManager] Handling RPC request: method=${method}, id=${id}`
    );
    console.debug(
      `[WebSocketHostManager] Available RPC methods:`,
      Array.from(this.rpcMethodHandlers.keys())
    );

    const handler = this.rpcMethodHandlers.get(method);

    if (!handler) {
      console.warn(
        `[WebSocketHostManager] No handler registered for RPC method: ${method}`
      );
      this.sendMessage({
        type: "rpc_response",
        id,
        error: { code: -32601, message: `Method not found: ${method}` }
      });
      return;
    }

    console.debug(`[WebSocketHostManager] Found handler for method: ${method}`);
    handler(message)
      .then((response) => {
        console.debug(
          `[WebSocketHostManager] RPC handler response for ${method}:`,
          response
        );
        this.sendMessage({
          type: "rpc_response",
          id,
          ...response // Send the entire response object
        });
      })
      .catch((error) => {
        console.error(
          `[WebSocketHostManager] Error in RPC handler for method ${method}:`,
          error
        );
        this.sendMessage({
          type: "rpc_response",
          id,
          error: {
            code: -32603,
            message: "Internal error",
            data: error.message
          }
        });
      });
  }

  /**
   * Sends a message via WebSocket
   */
  public sendMessage(message: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      console.debug(
        "[WebSocketHostManager] Sending message:",
        JSON.stringify(message, null, 2)
      );
      this.ws.send(JSON.stringify(message));
    } else {
      console.warn(
        "[WebSocketHostManager] Cannot send message: WebSocket not connected. State:",
        this.ws?.readyState
      );
    }
  }

  /**
   * Registers a message handler
   */
  public registerHandler(type: string, handler: MessageHandler): void {
    this.messageHandlers.set(type, handler);
  }

  /**
   * Registers an RPC method handler
   */
  public registerRpcMethod(method: string, handler: RpcHandler): void {
    this.rpcMethodHandlers.set(method, handler);
  }

  /**
   * Sends an RPC request to the MCP Host and returns a promise for the response
   */
  public rpcRequest(
    rpc: RpcRequest,
    options: RpcRequestOptions = {}
  ): Promise<RpcResponse> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(
        new Error("Cannot send RPC request: WebSocket not connected")
      );
    }

    const id = rpc.id ?? this.generateRequestId();
    console.log("rpcRequest id", id);
    const method = rpc.method;
    const params = rpc.params;
    const { timeout = 300000 } = options; // 5 minutes timeout for RPC requests

    console.debug(
      `[WebSocketHostManager] Sending RPC request: ${method} (id: ${id})`
    );

    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(
          new Error(
            `RPC request timeout: ${method} (id: ${id}), timeout: ${timeout}ms`
          )
        );
      }, timeout);

      this.pendingRequests.set(id, { resolve, reject, timeoutId });

      this.sendMessage({
        type: "rpc_request",
        id,
        method,
        params
      });
    });
  }

  /**
   * Generates a unique ID for RPC requests
   */
  private generateRequestId(): string {
    return `rpc_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Gets the current connection status
   */
  public getStatus() {
    return { ...this.status };
  }

  /**
   * Stops the MCP Host (disconnects WebSocket)
   */
  public async stopMcpHost(): Promise<boolean> {
    console.debug(
      "[WebSocketHostManager] Stopping MCP Host (disconnecting WebSocket)"
    );
    this.disconnect();
    return true;
  }

  /**
   * Updates the WebSocket URL
   */
  public setWebSocketUrl(url: string): void {
    this.wsUrl = url;
  }
}
