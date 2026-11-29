import { createLogger } from "@cot/extension-logger";
import { extensionAuthStore } from "@cot/extension-storage/lib/auth/extensionAuth";
import { authSyncService } from "@cot/extension-storage/lib/services/authSyncService";
import { extensionConfigSyncService } from "@cot/extension-storage/lib/services/extensionConfigSyncService";

const logger = createLogger("AuthHandler");

/**
 * Message types for auth communication
 */
enum AuthMessageType {
  LOGIN = "AUTH_LOGIN",
  LOGOUT = "AUTH_LOGOUT",
  GET_PROFILE = "AUTH_GET_PROFILE",
  CHECK_AUTH = "AUTH_CHECK_AUTH"
}

/**
 * Handle authentication-related messages from the extension
 */
export async function handleAuthMessage(
  message: { type: string; data?: any },
  sender: chrome.runtime.MessageSender
): Promise<any> {
  logger.info("Received auth message", {
    type: message.type,
    senderUrl: sender.tab?.url ?? null,
    senderId: sender.id ?? null
  });

  switch (message.type) {
    case AuthMessageType.LOGIN:
      return await handleLogin();

    case AuthMessageType.LOGOUT:
      return await handleLogout();

    case AuthMessageType.GET_PROFILE:
      return await handleGetProfile();

    case AuthMessageType.CHECK_AUTH:
      return await handleCheckAuth();

    default:
      return { success: false, error: "Unknown auth message type" };
  }
}

/**
 * Handle login request
 */
async function handleLogin(): Promise<any> {
  try {
    logger.info("Handling login request");
    // Runs Cot's sign-in window to the end, then tells the side panel.
    const result = await authSyncService.initiateLogin();
    if (result.success) {
      void extensionConfigSyncService.initialize();
      await notifyUIAboutLoginSuccess();
    }
    return result;
  } catch (error) {
    logger.error("Login handler error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Login failed"
    };
  }
}

/**
 * Handle logout request
 */
async function handleLogout(): Promise<any> {
  try {
    logger.info("Handling logout request");
    extensionConfigSyncService.stop();
    await authSyncService.logout();
    return { success: true };
  } catch (error) {
    console.error("Logout handler error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Logout failed"
    };
  }
}

/**
 * Handle get profile request
 */
async function handleGetProfile(): Promise<any> {
  try {
    logger.info("Handling get profile request");
    const profile = await authSyncService.fetchUserProfile();
    return {
      success: true,
      user: profile
    };
  } catch (error) {
    console.error("Get profile handler error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get profile"
    };
  }
}

/**
 * Handle check authentication status
 */
async function handleCheckAuth(): Promise<any> {
  try {
    logger.info("Handling check auth request");
    const isAuthenticated = await authSyncService.isAuthenticated();
    const profile = isAuthenticated
      ? await authSyncService.getCurrentUser()
      : null;

    return {
      success: true,
      isAuthenticated,
      user: profile
    };
  } catch (error) {
    console.error("Check auth handler error:", error);
    return {
      success: false,
      isAuthenticated: false,
      user: null
    };
  }
}

/**
 * Notify UI components about successful login
 */
async function notifyUIAboutLoginSuccess(): Promise<void> {
  try {
    // Get current user profile
    const userProfile = await extensionAuthStore.getUserProfile();

    // Send message to all connected ports (like side panel)
    chrome.runtime
      .sendMessage({
        type: "AUTH_LOGIN_SUCCESS_NOTIFICATION",
        data: {
          isAuthenticated: true,
          user: userProfile
        }
      })
      .catch(() => {
        // Ignore errors if no listeners are available
      });
  } catch (error) {
    logger.error("Failed to notify UI about login success:", error);
  }
}

/**
 * Initialize auth handler
 * Starts sync if user is already authenticated
 */
export async function initializeAuthHandler(): Promise<void> {
  // Check if user is already authenticated
  const isAuthenticated = await authSyncService.isAuthenticated();
  logger.info("initializeAuthHandler", {
    isAuthenticated
  });
  if (isAuthenticated) {
    authSyncService.startPeriodicSync();
    await extensionConfigSyncService.initialize();
  }
}
