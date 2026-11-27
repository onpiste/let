import { useMcpHost } from "@onpiste/shared/lib/hooks/useMcpHost";
import { Network } from "lucide-react";
import type React from "react";
import { memo, useCallback, useMemo } from "react";

interface McpIconProps {
  className?: string;
}

const McpIconComponent: React.FC<McpIconProps> = ({ className = "" }) => {
  const { status, loading, error, startMcpHost, stopMcpHost, refreshStatus } = useMcpHost();

  const handleClick = useCallback(async () => {
    if (loading) {
      return;
    }

    // Immediately trigger a status refresh for faster visual feedback
    refreshStatus();

    if (status.isConnected) {
      await stopMcpHost();
    } else {
      await startMcpHost({ runMode: "stdio" });
    }

    // Trigger another refresh after the operation
    setTimeout(() => refreshStatus(), 100);
  }, [status.isConnected, loading, startMcpHost, stopMcpHost, refreshStatus]);

  // Calculate connection health based on heartbeat - memoized
  const connectionHealth = useMemo(() => {
    if (!status.isConnected || !status.lastHeartbeat) {
      return "disconnected";
    }

    const now = Date.now();
    const timeSinceHeartbeat = now - status.lastHeartbeat;

    if (timeSinceHeartbeat > 30000) {
      return "warning"; // 30 seconds
    }
    if (timeSinceHeartbeat > 60000) {
      return "error"; // 1 minute
    }
    return "healthy";
  }, [status.isConnected, status.lastHeartbeat]);

  // Get visual state for styling - memoized
  const visualState = useMemo(() => {
    if (loading) {
      return "connecting";
    }
    if (error) {
      return "error";
    }
    if (!status.isConnected) {
      return "disconnected";
    }

    return connectionHealth;
  }, [loading, error, status.isConnected, connectionHealth]);

  // Get icon color - memoized
  const iconColor = useMemo(() => {
    switch (visualState) {
      case "connecting":
        return "animate-pulse text-yellow-500";
      case "healthy":
        return "text-green-500 mcp-heartbeat";
      case "warning":
        return "text-orange-500 mcp-warning-pulse";
      case "error":
        return "text-red-500";
      default:
        return "text-blue-500";
    }
  }, [visualState]);

  // Get detailed status text for tooltip - memoized to update when status changes
  const detailedStatus = useMemo(() => {
    // Calculate visual state inline to avoid dependency issues
    let visualState: string;
    if (loading) {
      visualState = "connecting";
    } else if (error) {
      visualState = "error";
    } else if (!status.isConnected) {
      visualState = "disconnected";
    } else {
      // Calculate connection health inline
      if (!status.isConnected || !status.lastHeartbeat) {
        visualState = "disconnected";
      } else {
        const now = Date.now();
        const timeSinceHeartbeat = now - status.lastHeartbeat;

        if (timeSinceHeartbeat > 30000) {
          visualState = "warning"; // 30 seconds
        } else if (timeSinceHeartbeat > 60000) {
          visualState = "error"; // 1 minute
        } else {
          visualState = "healthy";
        }
      }
    }

    if (loading) {
      return "Connecting to MCP...";
    }

    switch (visualState) {
      case "healthy": {
        return `Connected `;
      }
      case "error":
        return `Connection Failed`;
      default:
        return "MCP Not Connected";
    }
  }, [status, loading, error]);

  // Get loading text with animated dots
  const getLoadingText = () => {
    return "Connecting to MCP";
  };

  return (
    <>
      <span className="text-sm text-gray-500 dark:text-gray-400">
        {loading ? (
          <span className="flex items-center">
            {getLoadingText()}
            <span className="ml-1 animate-pulse">...</span>
          </span>
        ) : (
          detailedStatus
        )}
      </span>
      <button
        onClick={handleClick}
        disabled={loading}
        className={`rounded-md transition-colors duration-200 hover:bg-gray-100 dark:hover:bg-gray-700 ${
          loading ? "cursor-not-allowed" : "cursor-pointer"
        } ${className}`}
        title={detailedStatus}
      >
        <Network className={`size-5 transition-colors duration-200 ${iconColor}`} />
      </button>
    </>
  );
};

// Memoize the component to prevent unnecessary re-renders
export const McpIcon = memo(McpIconComponent);
