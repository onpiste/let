import { log } from "../log/logger";

/**
 * Whether the user's browser is connected. When it can't be told, the turn
 * goes on without the browser tools.
 */
export async function linkConnected(
  link: { status(): Promise<{ connected: boolean }> },
  chatId: string
) {
  try {
    return (await link.status()).connected;
  } catch (error) {
    log
      .with({ chatId })
      .warn("chat", "Browser link status failed", { error: String(error) });
    return false;
  }
}
