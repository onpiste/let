/**
 * Tool Registry - Centralized tool management with OpenAI format conversion
 *
 * This registry manages all browser actions and converts them to OpenAI's
 * function calling (tools) format. It provides a unified interface for:
 * - Registering actions as tools
 * - Converting Zod schemas to JSON Schema for OpenAI
 * - Looking up and executing tools
 */

import { createLogger } from "@onpiste/logger";
import type { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import type { OpenAITool } from "../llm/types";
import { ActionResult } from "../types";
import type { Action } from "./builder";

const logger = createLogger("tool-registry");

/**
 * Metadata about a registered tool
 */
export interface ToolMetadata {
  name: string;
  description: string;
  action: Action;
  inputSchema: Record<string, unknown>;
  hasIndex: boolean;
}

/**
 * Tool Registry - Singleton for managing browser action tools
 */
export class ToolRegistry {
  private static instance: ToolRegistry | null = null;
  private tools: Map<string, ToolMetadata> = new Map();
  private initialized = false;

  private constructor() {}

  /**
   * Get the singleton instance
   */
  static getInstance(): ToolRegistry {
    if (!ToolRegistry.instance) {
      ToolRegistry.instance = new ToolRegistry();
    }
    return ToolRegistry.instance;
  }

  /**
   * Reset the singleton instance (useful for testing)
   */
  static resetInstance(): void {
    ToolRegistry.instance = null;
  }

  /**
   * Register actions from ActionBuilder
   */
  registerActions(actions: Action[]): void {
    for (const action of actions) {
      this.registerAction(action);
    }
    this.initialized = true;
    logger.debug(`Registered ${actions.length} actions as tools`);
  }

  /**
   * Register a single action as a tool
   */
  private registerAction(action: Action): void {
    const schema = action.schema;
    const inputSchema = this.convertZodToJsonSchema(schema.schema);

    const metadata: ToolMetadata = {
      name: schema.name,
      description: schema.description,
      action,
      inputSchema,
      hasIndex: action.hasIndex,
    };

    this.tools.set(schema.name, metadata);
    logger.debug(`Registered tool: ${schema.name}`);
  }

  /**
   * Convert a Zod schema to JSON Schema for OpenAI
   */
  private convertZodToJsonSchema(zodSchema: z.ZodType): Record<string, unknown> {
    try {
      const jsonSchema = zodToJsonSchema(zodSchema, {
        $refStrategy: "none",
        target: "openApi3",
      });

      // Remove $schema property as OpenAI doesn't need it
      if (typeof jsonSchema === "object" && jsonSchema !== null) {
        const { $schema, ...rest } = jsonSchema as Record<string, unknown>;
        return rest;
      }

      return jsonSchema as Record<string, unknown>;
    } catch (error) {
      logger.error(`Failed to convert Zod schema to JSON Schema:`, error);
      // Return a minimal valid schema
      return { type: "object", properties: {} };
    }
  }

  /**
   * Get a tool by name
   */
  getTool(name: string): ToolMetadata | undefined {
    return this.tools.get(name);
  }

  /**
   * Get all registered tools
   */
  getAllTools(): ToolMetadata[] {
    return Array.from(this.tools.values());
  }

  /**
   * Get all tool names
   */
  getToolNames(): string[] {
    return Array.from(this.tools.keys());
  }

  /**
   * Check if a tool exists
   */
  hasTool(name: string): boolean {
    return this.tools.has(name);
  }

  /**
   * Get the number of registered tools
   */
  getToolCount(): number {
    return this.tools.size;
  }

  /**
   * Check if the registry is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get tools in OpenAI format for the tools parameter
   */
  getToolsForOpenAI(): OpenAITool[] {
    return this.getAllTools().map((tool) => ({
      type: "function" as const,
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema,
      },
    }));
  }

  /**
   * Get tools for a specific subset of actions
   */
  getToolsForOpenAISubset(toolNames: string[]): OpenAITool[] {
    return toolNames
      .map((name) => this.tools.get(name))
      .filter((tool): tool is ToolMetadata => tool !== undefined)
      .map((tool) => ({
        type: "function" as const,
        function: {
          name: tool.name,
          description: tool.description,
          parameters: tool.inputSchema,
        },
      }));
  }

  /**
   * Execute a tool by name with the given arguments
   */
  async executeTool(name: string, args: unknown): Promise<ActionResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool not found: ${name}`);
    }

    logger.debug(`Executing tool: ${name}`, { args });
    return await tool.action.call(args);
  }

  /**
   * Get the action for a tool
   */
  getAction(name: string): Action | undefined {
    return this.tools.get(name)?.action;
  }

  /**
   * Check if a tool has an index argument
   */
  toolHasIndex(name: string): boolean {
    return this.tools.get(name)?.hasIndex ?? false;
  }

  /**
   * Get tool descriptions for prompt generation (legacy support)
   */
  getToolDescriptions(): string {
    return this.getAllTools()
      .map((tool) => `- ${tool.name}: ${tool.description}`)
      .join("\n");
  }

  /**
   * Clear all registered tools
   */
  clear(): void {
    this.tools.clear();
    this.initialized = false;
  }
}

/**
 * Export singleton instance
 */
export const toolRegistry = ToolRegistry.getInstance();

/**
 * Convenience functions that use the singleton instance
 */
export function getToolsForOpenAI(): OpenAITool[] {
  return toolRegistry.getToolsForOpenAI();
}

export function getTool(name: string): ToolMetadata | undefined {
  return toolRegistry.getTool(name);
}

export function hasTool(name: string): boolean {
  return toolRegistry.hasTool(name);
}

export async function executeTool(name: string, args: unknown): Promise<ActionResult> {
  return await toolRegistry.executeTool(name, args);
}

export function getAction(name: string): Action | undefined {
  return toolRegistry.getAction(name);
}
