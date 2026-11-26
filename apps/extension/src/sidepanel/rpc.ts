import browser from "webextension-polyfill";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Ask the background for something and turn its error shape into a throw. */
export async function request<T>(message: Record<string, unknown>): Promise<T> {
  const result: unknown = await browser.runtime.sendMessage(message);
  if (isRecord(result) && "error" in result) {
    throw new Error(String(result.error));
  }
  // Trust boundary: the background is this extension's own code.
  return result as T;
}
