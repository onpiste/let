/**
 * Sanitize text input for Notion API
 * Removes control characters and ensures valid UTF-8
 */
export function sanitizeText(text: string, maxLength: number): string {
  if (!text) {
    return "";
  }

  // Remove null bytes and other control characters except newlines and tabs
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Need to sanitize control characters for Notion API
  let sanitized = text.replace(/[\x00-\x08\x0B-\x0C\x0E-\x1F\x7F]/g, "");

  // Truncate to max length
  if (sanitized.length > maxLength) {
    sanitized = sanitized.substring(0, maxLength);
  }

  return sanitized;
}

/**
 * Sanitize field name for Notion property names
 * Notion has restrictions: max 100 chars, no special chars in certain positions
 */
export function sanitizeFieldName(fieldName: string): string {
  if (!fieldName) {
    return "Untitled";
  }

  // Remove leading/trailing whitespace
  let sanitized = fieldName.trim();

  // Replace problematic characters
  sanitized = sanitized.replace(/[^\w\s-]/g, "_");

  // Ensure it doesn't start with a number
  if (/^\d/.test(sanitized)) {
    sanitized = `Field_${sanitized}`;
  }

  // Truncate to 100 characters
  sanitized = sanitized.substring(0, 100);

  return sanitized || "Untitled";
}
