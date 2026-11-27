import { Client } from "@notionhq/client";
import { notionSettingsStore } from "../../../unified/appSettings";
import type { ValidationResult } from "../types";
import { sanitizeError } from "../utils/errorHandling";

/**
 * Notion Client wrapper with connection management
 */
export class NotionClient {
  private static instance: Client | null = null;

  /**
   * Get or create Notion client instance
   */
  static async getClient(): Promise<Client | null> {
    try {
      const settings = await notionSettingsStore.getSettings();

      if (!settings.integrationToken) {
        return null;
      }

      // If token changed, reset client
      if (NotionClient.instance) {
        // Check if we need to recreate the client (token changed)
        // For simplicity, we'll recreate on each call since token changes are rare
        NotionClient.instance = null;
      }

      // Create new client
      NotionClient.instance = new Client({
        auth: settings.integrationToken,
      });

      return NotionClient.instance;
    } catch (error) {
      console.error("Failed to create Notion client:", error);
      return null;
    }
  }

  /**
   * Validate Notion connection and page access
   */
  static async validateConnection(): Promise<ValidationResult> {
    try {
      const settings = await notionSettingsStore.getSettings();

      if (!settings.integrationToken) {
        return { valid: false, error: "Integration token is required" };
      }

      const client = await NotionClient.getClient();
      if (!client) {
        return { valid: false, error: "Failed to create Notion client" };
      }

      const warnings: string[] = [];

      // If parentPageId is provided, validate access to it
      if (settings.parentPageId) {
        try {
          const page = await client.pages.retrieve({
            page_id: settings.parentPageId,
          });

          // Check if we can actually create child pages
          if (!page) {
            warnings.push("Unable to verify parent page access");
          }
        } catch (error: any) {
          if (error.code === "object_not_found") {
            return { valid: false, error: "Parent page not found or not shared with integration" };
          }
          throw error;
        }
      } else {
        // No parent page specified, will create in workspace root
        warnings.push("No parent page specified. Database will be created in workspace root.");
      }

      // Test that we can access the workspace by listing users
      try {
        await client.users.list({ page_size: 1 });
      } catch (error: any) {
        if (error.code === "unauthorized") {
          return { valid: false, error: "Integration token is invalid or unauthorized" };
        }
        // Don't fail validation if we can't list users, as some integrations may not have this permission
        warnings.push("Unable to verify workspace access");
      }

      // Update last validated timestamp
      await notionSettingsStore.updateSettings({
        lastValidated: Date.now(),
      });

      return {
        valid: true,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error: any) {
      const sanitizedError = sanitizeError(error);
      console.error("Notion validation error:", sanitizedError);
      return { valid: false, error: sanitizedError };
    }
  }

  /**
   * Reset the client (useful when token changes)
   */
  static resetClient(): void {
    NotionClient.instance = null;
  }
}
