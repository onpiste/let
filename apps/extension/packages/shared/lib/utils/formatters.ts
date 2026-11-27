/**
 * Format large numbers to human-readable format (for tokens/credits)
 * @param num Number to format
 * @param decimals Number of decimal places
 * @returns Formatted string, e.g., "10M", "5.2M", "1.5K"
 */
export function formatNumber(num: number, decimals = 1): string {
  if (num === 0) {
    return "0";
  }

  const absNum = Math.abs(num);
  const sign = num < 0 ? "-" : "";

  if (absNum >= 1_000_000_000) {
    // Billions
    return `${sign}${(absNum / 1_000_000_000).toFixed(decimals)}B`;
  }
  if (absNum >= 1_000_000) {
    // Millions
    return `${sign}${(absNum / 1_000_000).toFixed(decimals)}M`;
  }
  if (absNum >= 1_000) {
    // Thousands
    return `${sign}${(absNum / 1_000).toFixed(decimals)}K`;
  }

  return num.toLocaleString();
}
