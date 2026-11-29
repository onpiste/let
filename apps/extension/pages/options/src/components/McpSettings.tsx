import type React from "react";
import { useCallback, useEffect, useState } from "react";

import { useMcpHost } from "@cot/extension-shared/lib/hooks/useMcpHost";
import { generalSettingsStore } from "@cot/extension-storage";
import { Button } from "@cot/extension-ui/components/button";
import { Switch } from "@cot/extension-ui/components/switch";

interface McpSettingsProps {
  isDarkMode: boolean;
}

export const McpSettings: React.FC<McpSettingsProps> = ({ isDarkMode }) => {
  const { status, loading } = useMcpHost();

  // State for MCP icon display setting
  const [showMcpIcon, setShowMcpIcon] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);

  // State for WebSocket connection feedback
  const [wsConnectionStatus, setWsConnectionStatus] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  // State for WebSocket connection management
  const [wsUrl, setWsUrl] = useState("ws://localhost:19667");

  // Load general settings on component mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const settings = await generalSettingsStore.getSettings();
        setShowMcpIcon(settings.showMcpIconInSidepanel);

        // Load URLs from storage
        const stored = await chrome.storage.sync.get(["mcpWsUrl"]);
        if (stored.mcpWsUrl) {
          setWsUrl(stored.mcpWsUrl);
        }
      } catch (error) {
        console.error("Failed to load general settings:", error);
      } finally {
        setSettingsLoading(false);
      }
    };
    loadSettings();
  }, []);

  // Handle toggle of MCP icon display setting
  const handleMcpIconToggle = useCallback(async (enabled: boolean) => {
    try {
      await generalSettingsStore.updateSettings({
        showMcpIconInSidepanel: enabled
      });
      setShowMcpIcon(enabled);
    } catch (error) {
      console.error("Failed to update MCP icon setting:", error);
    }
  }, []);

  // Initialize installation guide visibility from localStorage on component mount

  // WebSocket connection management functions
  const handleWebSocketConnect = useCallback(async () => {
    setWsConnectionStatus(null);
    try {
      // Save URLs to storage
      await chrome.storage.sync.set({ mcpWsUrl: wsUrl });

      // Send message to background script to start MCP Host with WebSocket URL
      const response = await chrome.runtime.sendMessage({
        type: "startMcpHost",
        options: {
          wsUrl: wsUrl
        }
      });

      if (response.success) {
        setWsConnectionStatus({
          type: "success",
          message: "WebSocket connection established successfully"
        });
      } else {
        const errorMessage =
          response.error?.message || "WebSocket connection failed";
        setWsConnectionStatus({ type: "error", message: errorMessage });
        console.error("WebSocket connection failed:", response.error);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "WebSocket connection error";
      setWsConnectionStatus({ type: "error", message: errorMessage });
      console.error("WebSocket connection error:", error);
    }
  }, [wsUrl]);

  const handleWebSocketDisconnect = useCallback(async () => {
    setWsConnectionStatus(null);
    try {
      const response = await chrome.runtime.sendMessage({
        type: "stopMcpHost"
      });

      if (response.success) {
        setWsConnectionStatus({
          type: "info",
          message: "WebSocket connection disconnected successfully"
        });
      } else {
        const errorMessage =
          response.error?.message || "WebSocket disconnect failed";
        setWsConnectionStatus({ type: "error", message: errorMessage });
        console.error("WebSocket disconnect failed:", response.error);
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "WebSocket disconnect error";
      setWsConnectionStatus({ type: "error", message: errorMessage });
      console.error("WebSocket disconnect error:", error);
    }
  }, []);

  return (
    <div className={isDarkMode ? "text-gray-200" : "text-gray-800"}>
      <h1 className="mb-6 text-2xl font-bold">MCP Host Settings</h1>

      {/* WebSocket Connection Configuration */}
      <div
        className={`mb-8 rounded-lg border ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"} p-6 text-left shadow-sm`}
      >
        <h2
          className={`mb-4 text-left text-xl ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
        >
          WebSocket Connection Configuration
        </h2>
        <p className="mb-4">
          Configure the connection to the MCP Host server via WebSocket. This
          provides real-time communication with the MCP Host.
        </p>

        <div className="mb-4 flex flex-wrap items-center gap-3">
          {!status.isConnected && (
            <Button
              size="sm"
              onClick={handleWebSocketConnect}
              disabled={loading}
            >
              {loading ? (
                <>
                  <svg
                    className="mr-2 size-4 animate-spin"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Connecting...
                </>
              ) : (
                "Connect WebSocket"
              )}
            </Button>
          )}

          {status.isConnected && (
            <Button
              size="sm"
              variant="destructive"
              onClick={handleWebSocketDisconnect}
              disabled={loading}
            >
              Disconnect WebSocket
            </Button>
          )}

          {/* Connection Status Indicator */}
          <div className="flex items-center gap-2">
            <span
              className={`inline-block size-2 rounded-full ${
                status.isConnected
                  ? "bg-green-500"
                  : loading
                    ? "bg-yellow-500"
                    : "bg-gray-400"
              }`}
            />
            <span
              className={`text-sm ${
                status.isConnected
                  ? "text-green-600 dark:text-green-400"
                  : loading
                    ? "text-yellow-600 dark:text-yellow-400"
                    : isDarkMode
                      ? "text-gray-400"
                      : "text-gray-500"
              }`}
            >
              {status.isConnected
                ? "Connected"
                : loading
                  ? "Connecting"
                  : "Disconnected"}
            </span>
          </div>
        </div>

        {/* WebSocket Connection Feedback */}
        {wsConnectionStatus && (
          <div
            className={`mt-4 rounded-md p-3 ${
              wsConnectionStatus.type === "success"
                ? isDarkMode
                  ? "bg-green-900/50 text-green-300"
                  : "bg-green-50 text-green-700"
                : wsConnectionStatus.type === "error"
                  ? isDarkMode
                    ? "bg-red-900/50 text-red-300"
                    : "bg-red-50 text-red-700"
                  : isDarkMode
                    ? "bg-blue-900/50 text-blue-300"
                    : "bg-blue-50 text-blue-700"
            }`}
          >
            <div className="flex items-center">
              <span
                className={`mr-2 inline-block size-3 rounded-full ${
                  wsConnectionStatus.type === "success"
                    ? "bg-green-500"
                    : wsConnectionStatus.type === "error"
                      ? "bg-red-500"
                      : "bg-blue-500"
                }`}
              />
              <span>{wsConnectionStatus.message}</span>
            </div>
          </div>
        )}
      </div>

      {/* Advanced Settings Section */}
      <div
        className={`mb-8 rounded-lg border ${isDarkMode ? "border-slate-700 bg-slate-800" : "border-blue-100 bg-white"} p-6 text-left shadow-sm`}
      >
        <h2
          className={`mb-4 text-left text-xl ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}
        >
          Advanced Settings
        </h2>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3
                className={`text-base font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                Display MCP Icon on Sidepanel
              </h3>
              <p
                className={`text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
              >
                Show a clickable MCP icon in the sidepanel for quick access to
                start/stop MCP Host
              </p>
            </div>
            <div className="ml-4">
              {settingsLoading ? (
                <div className="h-6 w-12 animate-pulse rounded-full bg-gray-300 dark:bg-gray-600" />
              ) : (
                <Switch
                  checked={showMcpIcon}
                  onCheckedChange={handleMcpIconToggle}
                  aria-label="Display MCP Icon on Sidepanel"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
