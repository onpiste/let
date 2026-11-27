/**
 * Optimized Notion Service
 *
 * This is the new modular implementation of the Notion service that replaces the
 * monolithic 1,233-line notionService.ts file with a cleaner, more maintainable architecture.
 */

export * from "./api/DatabaseOperations";
export * from "./api/NotionClient";
export * from "./api/PageOperations";
export * from "./types";
export * from "./utils/errorHandling";
export * from "./utils/sanitizers";
export * from "./utils/titleGenerators";

// Main service class that orchestrates the different modules
import type { ChatMessage } from "../../chat/types";
import { DatabaseOperations } from "./api/DatabaseOperations";
import { NotionClient } from "./api/NotionClient";
import { PageOperations } from "./api/PageOperations";
import type {
  BatchSyncResult,
  NotionSyncResult,
  ScraperTableData,
  ValidationResult,
} from "./types";

/**
 * Notion Service - Main orchestrator class
 */
export class NotionService {
  /**
   * Get or create Notion client instance
   */
  static async getClient() {
    return NotionClient.getClient();
  }

  /**
   * Validate Notion connection and page access
   */
  static async validateConnection(): Promise<ValidationResult> {
    return NotionClient.validateConnection();
  }

  /**
   * Ensure database exists, create if missing
   */
  static async ensureDatabase() {
    return DatabaseOperations.ensureDatabase();
  }

  /**
   * Sync a single message to Notion as a rich text page
   */
  static async syncMessage(
    message: ChatMessage,
    pageUrl?: string,
    sessionId?: string,
    pageTitle?: string,
  ): Promise<NotionSyncResult> {
    return PageOperations.syncMessage(message, pageUrl, sessionId, pageTitle);
  }

  /**
   * Batch sync multiple messages to Notion as a single conversation page
   */
  static async syncMultipleMessages(
    messages: ChatMessage[],
    pageUrl?: string,
    sessionId?: string,
    pageTitle?: string,
  ): Promise<BatchSyncResult> {
    return PageOperations.syncMultipleMessages(messages, pageUrl, sessionId, pageTitle);
  }

  /**
   * Sync scraper table data to Notion
   * Creates a new database as a child page with the table data
   */
  static async syncScraperData(
    tableData: ScraperTableData,
    pageUrl?: string,
    sessionId?: string,
  ): Promise<NotionSyncResult> {
    return PageOperations.syncScraperData(tableData, pageUrl, sessionId);
  }

  /**
   * Sync scraper table data as a preview table block in Notion
   */
  static async syncScraperTablePreview(
    tableData: ScraperTableData | { fields: string[]; data: string[][] },
    pageUrl?: string,
    sessionId?: string,
  ): Promise<NotionSyncResult> {
    return PageOperations.syncScraperTablePreview(tableData, pageUrl, sessionId);
  }

  /**
   * Reset the client (useful when token changes)
   */
  static resetClient(): void {
    NotionClient.resetClient();
  }
}
