import type { ChatMessage } from "../../../chat/types";
import { notionSettingsStore } from "../../../unified/appSettings";
import type { BatchSyncResult, NotionSyncResult, ScraperTableData } from "../types";
import { retryWithBackoff, sanitizeError } from "../utils/errorHandling";
import { sanitizeFieldName, sanitizeText } from "../utils/sanitizers";
import { generateNotionTitle, generateScraperTitle } from "../utils/titleGenerators";
import { DatabaseOperations } from "./DatabaseOperations";
import { NotionClient } from "./NotionClient";

/**
 * Page operations for Notion integration
 */
export class PageOperations {
  /**
   * Sync a single message to Notion as a rich text page
   */
  static async syncMessage(
    message: ChatMessage,
    pageUrl?: string,
    sessionId?: string,
    pageTitle?: string,
  ): Promise<NotionSyncResult> {
    try {
      const client = await NotionClient.getClient();
      if (!client) {
        return { success: false, error: "Notion integration not configured" };
      }

      const settings = await notionSettingsStore.getSettings();

      // Determine message type
      if (message.type === "metrics") {
        return { success: false, error: "Metrics messages cannot be synced" };
      }

      // Create title from page title if available, otherwise use message content
      const title = generateNotionTitle(pageTitle, message.content);

      // Split content into chunks if it exceeds Notion's limit (2000 chars per block)
      const contentChunks: string[] = [];
      const maxChunkSize = 1900;
      let remainingContent = sanitizeText(message.content, 100000);

      while (remainingContent.length > 0) {
        contentChunks.push(remainingContent.substring(0, maxChunkSize));
        remainingContent = remainingContent.substring(maxChunkSize);
      }

      const warnings: string[] = [];
      if (contentChunks.length > 1) {
        warnings.push(`Message content split into ${contentChunks.length} blocks`);
      }

      // Build page children (content blocks)
      const children: any[] = [];

      // Add metadata section
      const metadataLines: string[] = [];
      if (pageUrl) {
        metadataLines.push(`🔗 Source: ${pageUrl}`);
      }
      if (sessionId) {
        metadataLines.push(`📝 Session: ${sessionId}`);
      }
      metadataLines.push(`⏰ Created: ${new Date(message.timestamp).toLocaleString()}`);
      metadataLines.push(`🤖 Actor: ${message.actor}`);

      if (metadataLines.length > 0) {
        children.push({
          object: "block",
          type: "callout",
          callout: {
            rich_text: [
              {
                type: "text",
                text: {
                  content: metadataLines.join("\n"),
                },
              },
            ],
            icon: {
              emoji: "ℹ️",
            },
            color: "gray_background",
          },
        });
      }

      // Add content blocks
      for (const chunk of contentChunks) {
        children.push({
          object: "block",
          type: "paragraph",
          paragraph: {
            rich_text: [
              {
                type: "text",
                text: {
                  content: chunk,
                },
              },
            ],
          },
        });
      }

      // Determine parent - use workspace if no parent page specified
      const parent: any = settings.parentPageId
        ? {
            type: "page_id",
            page_id: settings.parentPageId,
          }
        : ({
            type: "workspace",
            workspace: true,
          } as any);

      const response = await client.pages.create({
        parent,
        icon: {
          emoji: message.type === "scraper" ? "🕷️" : "🤖",
        },
        properties: {
          title: {
            title: [
              {
                text: {
                  content: title,
                },
              },
            ],
          },
        },
        children,
      });

      return {
        success: true,
        pageId: response.id,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error: any) {
      const sanitizedError = sanitizeError(error);
      console.error("Failed to sync message to Notion:", sanitizedError);
      return {
        success: false,
        error: sanitizedError,
      };
    }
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
    try {
      const client = await NotionClient.getClient();
      if (!client) {
        return {
          success: 0,
          failed: 1,
          errors: ["Notion integration not configured"],
        };
      }

      const settings = await notionSettingsStore.getSettings();

      // Filter out metrics messages
      const validMessages = messages.filter((msg) => msg.type !== "metrics");

      if (validMessages.length === 0) {
        return {
          success: 0,
          failed: 1,
          errors: ["No valid messages to sync"],
        };
      }

      // Create title from page title if available, otherwise use first message content
      const firstMessage = validMessages[0];
      const title = generateNotionTitle(pageTitle, firstMessage.content);

      // Build page children (content blocks)
      const children: any[] = [];

      // Add metadata header
      const metadataLines: string[] = [];
      if (pageUrl) {
        metadataLines.push(`🔗 Source: ${pageUrl}`);
      }
      if (sessionId) {
        metadataLines.push(`📝 Session: ${sessionId}`);
      }
      metadataLines.push(`💬 Messages: ${validMessages.length}`);
      metadataLines.push(`⏰ Created: ${new Date().toLocaleString()}`);

      children.push({
        object: "block",
        type: "callout",
        callout: {
          rich_text: [
            {
              type: "text",
              text: {
                content: metadataLines.join("\n"),
              },
            },
          ],
          icon: {
            emoji: "ℹ️",
          },
          color: "gray_background",
        },
      });

      // Add divider
      children.push({
        object: "block",
        type: "divider",
        divider: {},
      });

      // Add each message as a section
      for (const message of validMessages) {
        // Message header with actor and timestamp
        const actorEmoji = message.actor === "user" ? "👤" : "🤖";
        const actorName = message.actor === "user" ? "User" : "Agent";
        const timestamp = new Date(message.timestamp).toLocaleTimeString();

        children.push({
          object: "block",
          type: "heading_3",
          heading_3: {
            rich_text: [
              {
                type: "text",
                text: {
                  content: `${actorEmoji} ${actorName} - ${timestamp}`,
                },
              },
            ],
            color: message.actor === "user" ? "blue_background" : "green_background",
          },
        });

        // Split content into chunks if needed
        const contentChunks: string[] = [];
        const maxChunkSize = 1900;
        let remainingContent = sanitizeText(message.content, 100000);

        while (remainingContent.length > 0) {
          contentChunks.push(remainingContent.substring(0, maxChunkSize));
          remainingContent = remainingContent.substring(maxChunkSize);
        }

        // Add content blocks
        for (const chunk of contentChunks) {
          children.push({
            object: "block",
            type: "paragraph",
            paragraph: {
              rich_text: [
                {
                  type: "text",
                  text: {
                    content: chunk,
                  },
                },
              ],
            },
          });
        }

        // Add divider between messages
        children.push({
          object: "block",
          type: "divider",
          divider: {},
        });
      }

      // Determine parent - use workspace if no parent page specified
      const parent: any = settings.parentPageId
        ? {
            type: "page_id",
            page_id: settings.parentPageId,
          }
        : ({
            type: "workspace",
            workspace: true,
          } as any);

      // Create the page with all messages
      const response = await client.pages.create({
        parent,
        icon: {
          emoji: "💬",
        },
        properties: {
          title: {
            title: [
              {
                text: {
                  content: title,
                },
              },
            ],
          },
        },
        children: children.slice(0, 100), // Notion API limit: max 100 blocks per request
      });

      // If we have more than 100 blocks, append them
      if (children.length > 100) {
        const remainingBlocks = children.slice(100);
        const batchSize = 100;

        for (let i = 0; i < remainingBlocks.length; i += batchSize) {
          const batch = remainingBlocks.slice(i, i + batchSize);
          await client.blocks.children.append({
            block_id: response.id,
            children: batch,
          });

          // Add delay to avoid rate limits
          if (i + batchSize < remainingBlocks.length) {
            await new Promise((resolve) => setTimeout(resolve, 300));
          }
        }
      }

      return {
        success: validMessages.length,
        failed: 0,
        errors: [],
      };
    } catch (error: any) {
      const sanitizedError = sanitizeError(error);
      console.error("Failed to sync messages to Notion:", sanitizedError);
      return {
        success: 0,
        failed: 1,
        errors: [sanitizedError],
      };
    }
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
    try {
      const client = await NotionClient.getClient();
      if (!client) {
        return { success: false, error: "Notion integration not configured" };
      }

      // Ensure database exists (auto-create if needed)
      const dbResult = await DatabaseOperations.ensureDatabase();
      if (!dbResult.success || !dbResult.databaseId) {
        return { success: false, error: dbResult.error || "Failed to setup database" };
      }

      const _settings = await notionSettingsStore.getSettings();

      // First, create a page in the main database
      const timestamp = new Date();
      const title = generateScraperTitle(tableData, pageUrl);

      const mainPage = await client.pages.create({
        parent: {
          type: "database_id",
          database_id: dbResult.databaseId,
        },
        properties: {
          Title: {
            title: [
              {
                text: {
                  content: title,
                },
              },
            ],
          },
          Type: {
            select: {
              name: "Scraper",
            },
          },
          Content: {
            rich_text: [
              {
                text: {
                  content: `Table with ${tableData.data.length} rows and ${tableData.fields.length} columns`,
                },
              },
            ],
          },
          ...(pageUrl && {
            URL: {
              url: pageUrl,
            },
          }),
          Timestamp: {
            date: {
              start: timestamp.toISOString(),
            },
          },
          ...(sessionId && {
            "Session ID": {
              rich_text: [
                {
                  text: {
                    content: sessionId,
                  },
                },
              ],
            },
          }),
          "Synced At": {
            date: {
              start: timestamp.toISOString(),
            },
          },
        },
      });

      // Create properties for the database (limit to first 50 fields due to Notion limitations)
      const properties: Record<string, any> = {
        Name: {
          title: {},
        },
      };

      const warnings: string[] = [];
      const fieldsToUse = tableData.fields.slice(0, 49); // Leave room for Name field

      if (tableData.fields.length > 49) {
        warnings.push(
          `Table has ${tableData.fields.length} fields, only first 49 synced due to Notion limitations`,
        );
      }
      for (const field of fieldsToUse) {
        // Clean field name (Notion has restrictions on property names)
        const cleanFieldName = sanitizeFieldName(field);
        properties[cleanFieldName] = {
          rich_text: {},
        };
      }

      // Create a database as a child of the main page
      const database = await client.databases.create({
        parent: {
          type: "page_id",
          page_id: mainPage.id,
        },
        title: [
          {
            text: {
              content: "Scraped Data",
            },
          },
        ],
        properties,
      });

      // Insert data rows (batch in groups of 10 to avoid rate limits)
      const batchSize = 10;
      const rowsToInsert = tableData.data.slice(0, 100); // Limit to 100 rows to avoid timeouts

      if (tableData.data.length > 100) {
        warnings.push(
          `Table has ${tableData.data.length} rows, only first 100 synced to avoid timeouts`,
        );
      }

      for (let i = 0; i < rowsToInsert.length; i += batchSize) {
        const batch = rowsToInsert.slice(i, i + batchSize);

        await Promise.all(
          batch.map(async (row, index) => {
            const rowProperties: Record<string, any> = {
              Name: {
                title: [
                  {
                    text: {
                      content: `Row ${i + index + 1}`,
                    },
                  },
                ],
              },
            };

            // Add data for each field
            for (const field of fieldsToUse) {
              const cleanFieldName = sanitizeFieldName(field);
              const value = row[field];
              const valueStr = value != null ? sanitizeText(String(value), 1900) : "";

              rowProperties[cleanFieldName] = {
                rich_text: [
                  {
                    text: {
                      content: valueStr,
                    },
                  },
                ],
              };
            }

            try {
              await retryWithBackoff(() =>
                client.pages.create({
                  parent: {
                    type: "database_id",
                    database_id: database.id,
                  },
                  properties: rowProperties,
                }),
              );
            } catch (error) {
              console.error(`Failed to insert row ${i + index + 1}:`, error);
            }
          }),
        );

        // Add a small delay between batches to avoid rate limits
        if (i + batchSize < rowsToInsert.length) {
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      }

      return {
        success: true,
        pageId: mainPage.id,
        databaseId: database.id,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error: any) {
      const sanitizedError = sanitizeError(error);
      console.error("Failed to sync scraper data to Notion:", sanitizedError);
      return {
        success: false,
        error: sanitizedError,
      };
    }
  }

  /**
   * Sync scraper table data as a preview table block in Notion
   * Creates a table block (not a database) with preview data
   * Supports both array format (string[][]) and object format (Record<string, unknown>[])
   */
  static async syncScraperTablePreview(
    tableData: ScraperTableData | { fields: string[]; data: string[][] },
    pageUrl?: string,
    sessionId?: string,
  ): Promise<NotionSyncResult> {
    try {
      const client = await NotionClient.getClient();
      if (!client) {
        return { success: false, error: "Notion integration not configured" };
      }

      const settings = await notionSettingsStore.getSettings();

      // Limit columns to Notion's maximum (100 columns)
      const maxColumns = 100;
      const fieldsToUse = tableData.fields.slice(0, maxColumns);
      const warnings: string[] = [];

      if (tableData.fields.length > maxColumns) {
        warnings.push(
          `Table has ${tableData.fields.length} columns, only first ${maxColumns} synced due to Notion limitations`,
        );
      }

      // Limit rows to avoid timeouts (recommended: 100 rows for table blocks)
      // But we'll use preview limit (2000) and let user know if truncated
      const maxRows = 100; // Notion table blocks work best with smaller datasets
      const rowsToUse = tableData.data.slice(0, maxRows);

      if (tableData.data.length > maxRows) {
        warnings.push(
          `Table has ${tableData.data.length} rows, only first ${maxRows} synced to avoid timeouts. Use database sync for full data.`,
        );
      }

      // Normalize data format: convert array format to object format if needed
      // Check if first row is an array (string[][]) vs object format (Record<string, unknown>[])
      const isArrayFormat = rowsToUse.length > 0 && Array.isArray(rowsToUse[0]);
      const normalizedRows = isArrayFormat
        ? (rowsToUse as string[][]).map((row) => {
            const obj: Record<string, unknown> = {};
            fieldsToUse.forEach((field, index) => {
              obj[field] = row[index] || "";
            });
            return obj;
          })
        : (rowsToUse as Array<Record<string, unknown>>);

      // Create a page for the table preview
      const timestamp = new Date();
      const title = generateScraperTitle(tableData, pageUrl);

      // Determine parent - use parent page if specified, otherwise workspace
      const parent: any = settings.parentPageId
        ? {
            type: "page_id",
            page_id: settings.parentPageId,
          }
        : ({
            type: "workspace",
            workspace: true,
          } as any);

      // Create the page
      const page = await client.pages.create({
        parent,
        icon: {
          emoji: "📊",
        },
        properties: {
          title: {
            title: [
              {
                text: {
                  content: title,
                },
              },
            ],
          },
        },
      });

      // Add metadata callout
      const metadataLines: string[] = [];
      if (pageUrl) {
        metadataLines.push(`🔗 Source: ${pageUrl}`);
      }
      if (sessionId) {
        metadataLines.push(`📝 Session: ${sessionId}`);
      }
      metadataLines.push(
        `📊 Rows: ${normalizedRows.length}${tableData.data.length > maxRows ? ` (of ${tableData.data.length} total)` : ""}`,
      );
      metadataLines.push(
        `📋 Columns: ${fieldsToUse.length}${tableData.fields.length > maxColumns ? ` (of ${tableData.fields.length} total)` : ""}`,
      );
      metadataLines.push(`⏰ Created: ${timestamp.toLocaleString()}`);

      if (warnings.length > 0) {
        metadataLines.push(`⚠️ Note: ${warnings.join(" ")}`);
      }

      // Prepare header row cells
      const headerCells = fieldsToUse.map((field) => [
        {
          type: "text" as const,
          text: {
            content: sanitizeText(field, 2000),
          },
        },
      ]);

      // Create both callout and table block in a single API call to reduce requests
      const blocksResponse = await client.blocks.children.append({
        block_id: page.id,
        children: [
          {
            object: "block",
            type: "callout",
            callout: {
              rich_text: [
                {
                  type: "text",
                  text: {
                    content: metadataLines.join("\n"),
                  },
                },
              ],
              icon: {
                emoji: "ℹ️",
              },
              color: "gray_background",
            },
          },
          {
            object: "block",
            type: "table",
            table: {
              table_width: fieldsToUse.length,
              has_column_header: true,
              has_row_header: false,
              children: [
                {
                  object: "block",
                  type: "table_row",
                  table_row: {
                    cells: headerCells,
                  },
                },
              ],
            } as any, // Type assertion needed due to Notion API type definitions
          },
        ],
      });

      // Get the table block ID from the response (second block in the results array)
      const tableBlockId = blocksResponse.results[1]?.id;
      if (!tableBlockId) {
        throw new Error("Failed to create table block");
      }

      // Add data rows in batches to avoid rate limits
      const batchSize = 10;
      for (let i = 0; i < normalizedRows.length; i += batchSize) {
        const batch = normalizedRows.slice(i, i + batchSize);

        const rowBlocks = batch.map((row) => {
          const cells = fieldsToUse.map((field) => {
            const value = row[field];
            const valueStr = value != null ? sanitizeText(String(value), 2000) : "";

            return [
              {
                type: "text" as const,
                text: {
                  content: valueStr,
                },
              },
            ];
          });

          return {
            object: "block" as const,
            type: "table_row" as const,
            table_row: {
              cells,
            },
          };
        });

        await retryWithBackoff(() =>
          client.blocks.children.append({
            block_id: tableBlockId,
            children: rowBlocks,
          }),
        );

        // Add delay between batches to avoid rate limits
        if (i + batchSize < normalizedRows.length) {
          await new Promise((resolve) => setTimeout(resolve, 300));
        }
      }

      return {
        success: true,
        pageId: page.id,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error: any) {
      const sanitizedError = sanitizeError(error);
      console.error("Failed to sync scraper table preview to Notion:", sanitizedError);
      return {
        success: false,
        error: sanitizedError,
      };
    }
  }
}
