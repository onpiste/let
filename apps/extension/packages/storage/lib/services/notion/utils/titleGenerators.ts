import type { ScraperTableData } from "../types";
import { sanitizeText } from "./sanitizers";

/**
 * Generate a Notion page title from page title or content
 * Uses page title if available, otherwise truncates content with ellipsis
 */
export function generateNotionTitle(
  pageTitle: string | undefined,
  fallbackContent: string,
): string {
  if (pageTitle) {
    return sanitizeText(pageTitle, 100);
  }
  const sanitized = sanitizeText(fallbackContent, 100);
  // Check if content was truncated by removing control chars first (same as sanitizeText)
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Need to match sanitizeText logic for accurate truncation detection
  const cleanedContent = fallbackContent.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, "");
  const wasTruncated = cleanedContent.length > 100;
  return wasTruncated ? `${sanitized}...` : sanitized;
}

/**
 * Generate a meaningful title for scraper data
 * Includes URL domain, field names, or first row data when available
 */
export function generateScraperTitle(
  tableData: ScraperTableData | { fields: string[]; data: string[][] },
  pageUrl?: string,
  maxLength = 100,
): string {
  const parts: string[] = [];

  // Extract domain from URL if available
  if (pageUrl) {
    try {
      const url = new URL(pageUrl);
      const domain = url.hostname.replace(/^www\./, "");
      parts.push(domain);
    } catch {
      // Invalid URL, skip
    }
  }

  // Add field names if available (first 2-3 fields)
  if (tableData.fields && tableData.fields.length > 0) {
    const fieldNames = tableData.fields
      .slice(0, 3)
      .map((f) => sanitizeText(f, 20))
      .filter((f) => f.length > 0)
      .join(", ");
    if (fieldNames) {
      parts.push(fieldNames);
    }
  }

  // Fallback to default if no meaningful parts
  if (parts.length === 0) {
    parts.push("Scraped Data");
  }

  // Join parts and truncate to max length
  let title = parts.join(" - ");
  if (title.length > maxLength) {
    title = `${title.substring(0, maxLength - 3)}...`;
  }

  return title;
}
