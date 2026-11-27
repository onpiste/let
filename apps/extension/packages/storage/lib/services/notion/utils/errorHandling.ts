/**
 * Sanitize error object to remove sensitive information
 */
export function sanitizeError(error: any): string {
  if (!error) {
    return "Unknown error";
  }

  // Extract only safe error information
  if (error.code) {
    const safeMessages: Record<string, string> = {
      unauthorized: "Invalid integration token",
      object_not_found: "Database not found or not shared with integration",
      rate_limited: "Rate limit exceeded",
      validation_error: "Invalid data format",
    };
    return safeMessages[error.code] || `Error code: ${error.code}`;
  }

  // Return only the message, not the full error object
  if (typeof error.message === "string") {
    // Remove any potential token fragments from error messages
    return error.message.replace(/secret_[a-zA-Z0-9]+/g, "[REDACTED]");
  }

  return "Unknown error occurred";
}

/**
 * Helper function to handle Notion API rate limits with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  initialDelayMs = 1000,
): Promise<T> {
  let lastError: any;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      // Check if it's a rate limit error
      if (error?.code === "rate_limited" && attempt < maxRetries) {
        const delayMs = initialDelayMs * 2 ** attempt;
        console.warn(
          `Rate limited by Notion API, retrying in ${delayMs}ms (attempt ${attempt + 1}/${maxRetries})`,
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      // If not a rate limit error or max retries reached, throw
      throw error;
    }
  }

  throw lastError;
}
