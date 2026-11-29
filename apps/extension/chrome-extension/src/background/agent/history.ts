import type { DOMHistoryElement } from "../browser/dom/history/view";
import type { BrowserStateHistory } from "../browser/views";
import {
  type ActionSchema,
  actionSchemaRegistry as schemas
} from "./actions/schemas";
import type { ActionResult, StepMetadata } from "./types";

/**
 * Registry of all action schemas for lookup by name
 */
const actionSchemaRegistry: Map<string, ActionSchema> = new Map(
  Object.values(schemas).map((schema) => [schema.name, schema])
);

export class AgentStepRecord {
  modelOutput: string | null;
  result: ActionResult[];
  state: BrowserStateHistory;
  metadata?: StepMetadata | null;

  constructor(
    modelOutput: string | null,
    result: ActionResult[],
    state: BrowserStateHistory,
    metadata?: StepMetadata | null
  ) {
    this.modelOutput = modelOutput;
    this.result = result;
    this.state = state;
    this.metadata = metadata;
  }
}

export class AgentStepHistory {
  history: AgentStepRecord[];

  constructor(history?: AgentStepRecord[]) {
    this.history = history ?? [];
  }
}

/**
 * Parse action from model output JSON string
 */
function parseActionFromModelOutput(
  modelOutput: string | null
): { name: string; args: Record<string, unknown> }[] {
  if (!modelOutput) {
    return [];
  }

  try {
    const parsed = JSON.parse(modelOutput);
    const actions = parsed.action;
    if (!Array.isArray(actions)) {
      return [];
    }

    const result: { name: string; args: Record<string, unknown> }[] = [];

    for (const action of actions) {
      if (action === null || typeof action !== "object") {
        continue;
      }

      const entries = Object.entries(action as Record<string, unknown>);
      if (entries.length === 0) {
        continue;
      }

      const [name, args] = entries[0];
      result.push({ name, args: (args as Record<string, unknown>) || {} });
    }

    return result;
  } catch {
    return [];
  }
}

/**
 * Format an element description from DOMHistoryElement
 */
function formatElementDescription(element: DOMHistoryElement | null): string {
  if (!element) {
    return "";
  }

  const parts: string[] = [];

  // Add tag name
  parts.push(element.tagName);

  // Add identifying attributes
  if (element.attributes.id) {
    parts.push(`id="${element.attributes.id}"`);
  }
  if (element.attributes.class) {
    parts.push(`class="${element.attributes.class}"`);
  }
  if (element.attributes.name) {
    parts.push(`name="${element.attributes.name}"`);
  }
  if (element.attributes["aria-label"]) {
    parts.push(`aria-label="${element.attributes["aria-label"]}"`);
  }
  if (element.attributes.placeholder) {
    parts.push(`placeholder="${element.attributes.placeholder}"`);
  }

  return parts.join(" ");
}

/**
 * Format key action arguments into a readable string
 * Filters out intent and other metadata fields
 */
function formatKeyArgs(actionArgs: Record<string, unknown>): string {
  // Fields to exclude from the output (metadata, not user-relevant)
  const excludeFields = new Set(["intent", "xpath"]);

  const keyArgs = Object.entries(actionArgs)
    .filter(
      ([key, value]) =>
        !excludeFields.has(key) &&
        value !== undefined &&
        value !== null &&
        value !== ""
    )
    .map(([key, value]) => {
      // Format the value based on type
      if (typeof value === "string") {
        // Truncate long strings
        const truncated =
          value.length > 50 ? `${value.substring(0, 50)}...` : value;
        return `${key}="${truncated}"`;
      }
      return `${key}=${value}`;
    });

  return keyArgs.join(", ");
}

/**
 * Format action description for LLM context
 * Uses ActionSchema descriptions and auto-formats arguments
 */
function formatActionDescription(
  actionName: string,
  actionArgs: Record<string, unknown>,
  interactedElement: DOMHistoryElement | null
): string {
  const elementDesc = formatElementDescription(interactedElement);
  const schema = actionSchemaRegistry.get(actionName);

  // Get base description from schema or use action name
  const baseDescription = schema?.description || actionName;

  // Format key arguments
  const argsStr = formatKeyArgs(actionArgs);

  // Build the description
  let description = baseDescription;

  // Add element info if available (for element-based actions)
  if (
    elementDesc &&
    (actionName.includes("click") ||
      actionName.includes("input") ||
      actionName.includes("select"))
  ) {
    description += ` on ${elementDesc}`;
  }

  // Add key arguments if any
  if (argsStr) {
    description += ` (${argsStr})`;
  }

  return description;
}

/**
 * Summarize execution history into LLM-friendly format
 * This provides context about what actions worked in a previous execution
 */
export function summarizeHistory(history: AgentStepHistory): string {
  if (history.history.length === 0) {
    return "";
  }

  const lines: string[] = [];
  lines.push("=== Previous Successful Execution ===");
  lines.push("");

  // Get starting URL
  const startingUrl = history.history[0]?.state.url;
  if (startingUrl) {
    lines.push(`Starting URL: ${startingUrl}`);
    lines.push("");
  }

  lines.push("Actions taken:");

  let stepNumber = 1;
  for (const record of history.history) {
    const actions = parseActionFromModelOutput(record.modelOutput);

    // Get interacted elements from results
    const interactedElements = record.result
      .map((r) => r.interactedElement)
      .filter((el): el is DOMHistoryElement => el !== null);

    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const interactedElement = interactedElements[i] || null;
      const description = formatActionDescription(
        action.name,
        action.args,
        interactedElement
      );

      // Check if action was successful
      const result = record.result[i];
      // A step with no recorded result counts as OK.
      const success = result === undefined || (result.success && !result.error);
      const statusIcon = success ? "OK" : "FAILED";

      lines.push(`${stepNumber}. [${statusIcon}] ${description}`);
      stepNumber++;
    }
  }

  // Get final result if available
  const lastRecord = history.history[history.history.length - 1];
  const lastResult = lastRecord?.result[lastRecord.result.length - 1];
  if (lastResult?.isDone && lastResult?.extractedContent) {
    lines.push("");
    lines.push("Final result:");
    // Truncate if too long
    const content = lastResult.extractedContent;
    const truncated =
      content.length > 500 ? `${content.substring(0, 500)}...` : content;
    lines.push(truncated);
  }

  lines.push("");
  lines.push("=== End of Previous Execution ===");
  lines.push("");
  lines.push(
    "Use the above as guidance. The page may have changed, so adapt your approach based on the current state."
  );

  return lines.join("\n");
}

/**
 * Extract the starting URL from history
 */
export function getStartingUrlFromHistory(
  history: AgentStepHistory
): string | null {
  if (history.history.length === 0) {
    return null;
  }
  return history.history[0]?.state.url || null;
}
