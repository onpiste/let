import { createLogger } from "@onpiste/logger";
import { extensionAuthStore } from "@onpiste/storage/lib/auth/extensionAuth";
import { authSyncService } from "@onpiste/storage/lib/services/authSyncService";
import { extensionConfigSyncService } from "@onpiste/storage/lib/services/extensionConfigSyncService";

const logger = createLogger("AuthHandler");

/**
 * Message types for auth communication
 */
enum AuthMessageType {
  LOGIN = "AUTH_LOGIN",
  LOGOUT = "AUTH_LOGOUT",
  GET_PROFILE = "AUTH_GET_PROFILE",
  CHECK_AUTH = "AUTH_CHECK_AUTH",
  EXTENSION_LOGIN_SUCCESS = "EXTENSION_LOGIN_SUCCESS",
}

/**
 * Handle authentication-related messages from the extension
 */
export async function handleAuthMessage(
  message: { type: string; data?: any },
  sender: chrome.runtime.MessageSender,
): Promise<any> {
  logger.info("Received auth message", {
    type: message.type,
    senderUrl: sender.tab?.url ?? null,
    senderId: sender.id ?? null,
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
 * Handle external messages from web pages (like login success)
 */
export async function handleExternalAuthMessage(
  message: { type: string; data?: any },
  sender: chrome.runtime.MessageSender,
): Promise<any> {
  // Only handle messages from allowed web pages
  const allowedDomains = ["onpiste.work", "localhost:8788", "localhost:3000"];

  const isValidSender =
    sender.tab?.url && allowedDomains.some((domain) => sender.tab?.url?.includes(domain));

  if (!isValidSender) {
    logger.warn("Invalid sender:", sender.tab?.url);
    return { success: false, error: "Invalid sender" };
  }

  logger.info("Received external auth message", {
    type: message.type,
    senderUrl: sender.tab?.url ?? null,
    hasToken: !!message.data?.token,
    hasTokenExpiry: typeof message.data?.tokenExpiry === "number",
  });
  return await handleExtensionLoginSuccess(message.data, sender);
}

/**
 * Handle login request
 */
async function handleLogin(): Promise<any> {
  try {
    logger.info("Handling login request");
    const result = await authSyncService.initiateLogin();
    return result;
  } catch (error) {
    logger.error("Login handler error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Login failed",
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
      error: error instanceof Error ? error.message : "Logout failed",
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
      user: profile,
    };
  } catch (error) {
    console.error("Get profile handler error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to get profile",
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
    const profile = isAuthenticated ? await authSyncService.getCurrentUser() : null;

    return {
      success: true,
      isAuthenticated,
      user: profile,
    };
  } catch (error) {
    console.error("Check auth handler error:", error);
    return {
      success: false,
      isAuthenticated: false,
      user: null,
    };
  }
}

/**
 * Handle extension login success from web page
 */
async function handleExtensionLoginSuccess(
  data: { token: string; tokenExpiry?: number },
  sender: chrome.runtime.MessageSender,
): Promise<any> {
  try {
    logger.info("Handling extension login success", {
      senderUrl: sender.tab?.url ?? null,
      hasToken: !!data?.token,
      hasTokenExpiry: typeof data?.tokenExpiry === "number",
    });

    if (!data?.token) {
      logger.error("No token found in message data");
      return {
        success: false,
        error: "No token provided in message",
      };
    }

    // Process the login success using the auth sync service
    const result = await authSyncService.processLoginSuccess(data.token, data.tokenExpiry);

    if (result.success) {
      logger.info("Login token processed successfully, starting config sync");
      // Start config sync in background without blocking login success response
      extensionConfigSyncService.initialize().catch((error) => {
        logger.error("Failed to initialize config sync after login:", error);
      });

      // Notify UI components about successful login
      await notifyUIAboutLoginSuccess();
      logger.info("Login success flow completed");
      return {
        success: true,
        message: "Token received and processed",
      };
    } else {
      return {
        success: false,
        error: result.error || "Failed to process login success",
      };
    }
  } catch (error) {
    logger.error("Extension login success handler error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to process login success",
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
          user: userProfile,
        },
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
    isAuthenticated,
  });
  if (isAuthenticated) {
    authSyncService.startPeriodicSync();
    await extensionConfigSyncService.initialize();
  }
}
