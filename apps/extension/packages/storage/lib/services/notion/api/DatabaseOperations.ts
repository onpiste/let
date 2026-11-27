import { notionSettingsStore } from "../../../unified/appSettings";
import type { DatabaseEnsureResult } from "../types";
import { sanitizeError } from "../utils/errorHandling";
import { NotionClient } from "./NotionClient";

/**
 * Database operations for Notion integration
 */
export class DatabaseOperations {
  /**
   * Ensure database exists, create if missing
   * This method checks if a database is configured, and if not, creates one automatically
   * Handles migration cases where users have manually created databases
   */
  static async ensureDatabase(): Promise<DatabaseEnsureResult> {
    try {
      const settings = await notionSettingsStore.getSettings();
      const client = await NotionClient.getClient();
      if (!client) {
        return { success: false, error: "Notion integration not configured" };
      }

      // If database already exists, verify it's accessible
      if (settings.databaseId) {
        try {
          // Try to retrieve the database to verify access
          const database = await client.databases.retrieve({ database_id: settings.databaseId });

          // Verify database has required properties for migration case
          const requiredProps = [
            "Title",
            "Type",
            "Content",
            "URL",
            "Timestamp",
            "Session ID",
            "Synced At",
          ];
          const existingProps = Object.keys(database.properties || {});
          const missingProps = requiredProps.filter((prop) => !existingProps.includes(prop));

          if (missingProps.length > 0) {
            console.warn(
              `Database missing properties: ${missingProps.join(", ")}. These will be added on sync.`,
            );
            // Return success anyway - properties can be added later if needed
            return {
              success: true,
              databaseId: settings.databaseId,
              created: false,
              migrated: true,
            };
          }

          return { success: true, databaseId: settings.databaseId, created: false };
        } catch (error: any) {
          // If database not found or not accessible, we'll create a new one
          console.warn(
            "Existing database not accessible, will create new one:",
            sanitizeError(error),
          );
          // Clear the invalid database ID
          await notionSettingsStore.updateSettings({ databaseId: "" });
        }
      }

      // Create new database
      // Determine parent for the database
      // Note: If no parent page is specified, we need to create a page first, then create database under it
      let parentPageId = settings.parentPageId;

      if (!parentPageId) {
        // Create a container page in workspace root first
        const containerPage = await client.pages.create({
          parent: {
            type: "workspace",
            workspace: true,
          } as any,
          icon: {
            emoji: "🤖",
          },
          properties: {
            title: {
              title: [
                {
                  text: {
                    content: "Onpiste Automation",
                  },
                },
              ],
            },
          },
        });
        parentPageId = containerPage.id;
      }

      // Create database with all required properties
      const database = await client.databases.create({
        parent: {
          type: "page_id",
          page_id: parentPageId,
        },
        title: [
          {
            text: {
              content: "Onpiste Automation Data",
            },
          },
        ],
        icon: {
          emoji: "🤖",
        },
        properties: {
          Title: {
            title: {},
          },
          Type: {
            select: {
              options: [
                { name: "Summary", color: "blue" },
                { name: "Scraper", color: "green" },
                { name: "Agent", color: "purple" },
                { name: "Ask", color: "orange" },
              ],
            },
          },
          Content: {
            rich_text: {},
          },
          URL: {
            url: {},
          },
          Timestamp: {
            date: {},
          },
          "Session ID": {
            rich_text: {},
          },
          "Synced At": {
            date: {},
          },
        },
      });

      // Save the database ID to settings
      await notionSettingsStore.updateSettings({
        databaseId: database.id,
      });

      return {
        success: true,
        databaseId: database.id,
        created: true,
      };
    } catch (error: any) {
      const sanitizedError = sanitizeError(error);
      console.error("Failed to ensure database:", sanitizedError);
      return {
        success: false,
        error: sanitizedError,
      };
    }
  }
}
