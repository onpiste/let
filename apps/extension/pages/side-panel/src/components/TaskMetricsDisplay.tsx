import type { TaskMetrics } from "@onpiste/storage";

/**
 * Formats time in milliseconds to a readable string
 */
function formatTime(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

/**
 * Formats a number with locale-specific formatting
 */
function formatNumber(num: number): string {
  return num.toLocaleString();
}

/**
 * Formats task metrics for display in a tooltip
 * @param metrics - Task metrics to format
 * @returns Formatted string for tooltip display
 */
export function formatMetricsTooltip(metrics: TaskMetrics): string {
  const timeStr = formatTime(metrics.executionTimeMs);
  const totalStr = formatNumber(metrics.totalTokens);

  if (metrics.totalTokens > 0) {
    const inputStr = formatNumber(metrics.promptTokens);
    const outputStr = formatNumber(metrics.completionTokens);
    return `Time: ${timeStr} • Total: ${totalStr} tokens • Input: ${inputStr} • Output: ${outputStr}`;
  }

  return `Time: ${timeStr} • Total: ${totalStr} tokens`;
}
