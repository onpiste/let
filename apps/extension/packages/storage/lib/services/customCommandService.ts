import { type CustomCommand, generalSettingsStore } from "../unified/appSettings";

export type { CustomCommand };

// Built-in commands that should always appear in suggestions
const BUILT_IN_COMMANDS: CustomCommand[] = [
  {
    id: "builtin-scraper",
    command: "@scraper",
    description: "Open scraper mode to extract structured data",
    prompt: "", // Built-in commands don't need prompts
    enabled: true,
    createdAt: Date.now(),
  },
  {
    id: "builtin-notion",
    command: "@notion",
    description: "Sync current conversation to Notion",
    prompt: "", // Built-in commands don't need prompts
    enabled: true,
    createdAt: Date.now(),
  },
  {
    id: "builtin-logseq",
    command: "@logseq",
    description: "Sync current conversation to Logseq",
    prompt: "", // Built-in commands don't need prompts
    enabled: true,
    createdAt: Date.now(),
  },
];

export class CustomCommandService {
  /**
   * Get all enabled custom commands
   */
  static async getEnabledCommands(): Promise<CustomCommand[]> {
    const settings = await generalSettingsStore.getSettings();
    return settings.customCommands.filter((cmd) => cmd.enabled);
  }

  /**
   * Search for commands matching the input
   * @param input The command prefix entered by the user
   * @returns List of matching commands sorted by relevance
   */
  static async searchCommands(input: string): Promise<CustomCommand[]> {
    const customCommands = await CustomCommandService.getEnabledCommands();

    // Merge custom commands with built-in commands
    const allCommands = [...customCommands, ...BUILT_IN_COMMANDS];

    if (!input) {
      return allCommands;
    }

    // Normalize input: remove @ if present
    const normalizedInput = input.startsWith("@") ? input.substring(1) : input;
    const searchTerm = normalizedInput.toLowerCase();

    // Calculate matching scores
    const scoredCommands = allCommands.map((cmd) => {
      // Normalize command name: remove @ if present
      const commandName = cmd.command.startsWith("@")
        ? cmd.command.toLowerCase().substring(1)
        : cmd.command.toLowerCase();
      const score = CustomCommandService.calculateMatchScore(
        searchTerm,
        commandName,
        cmd.description.toLowerCase(),
      );

      return { ...cmd, score };
    });

    // Sort by score descending (higher score first)
    return scoredCommands
      .filter((cmd) => cmd.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ score, ...cmd }) => cmd); // Remove the temporarily added score field
  }

  /**
   * Get command object by command string
   * @param command Full command string (e.g. "@summarize" or "summarize")
   * @returns Command object or undefined if not found
   */
  static async getCommandByCommandString(command: string): Promise<CustomCommand | undefined> {
    const customCommands = await CustomCommandService.getEnabledCommands();
    // Include built-in commands in the search
    const allCommands = [...customCommands, ...BUILT_IN_COMMANDS];

    // Normalize command for matching (handle both with and without @ prefix)
    const normalizedInput = command.startsWith("@") ? command : `@${command}`;
    const normalizedInputWithoutAt = command.startsWith("@") ? command.slice(1) : command;

    return allCommands.find((cmd) => {
      const cmdNormalized = cmd.command.startsWith("@") ? cmd.command : `@${cmd.command}`;
      const cmdWithoutAt = cmd.command.startsWith("@") ? cmd.command.slice(1) : cmd.command;
      // Match if either format matches
      return (
        cmd.command === command ||
        cmdNormalized === normalizedInput ||
        cmdWithoutAt === normalizedInputWithoutAt
      );
    });
  }

  /**
   * Execute a command and return the processed prompt
   * @param command Full command string (e.g. "@summarize")
   * @param context Contextual information
   * @returns Processed prompt string
   */
  static async executeCommand(
    command: string,
    context?: {
      pageContent?: string;
      pageTitle?: string;
      pageUrl?: string;
      userInput?: string;
    },
  ): Promise<string | null> {
    const matchedCommand = await CustomCommandService.getCommandByCommandString(command);

    if (!matchedCommand) {
      return null;
    }

    // Process the prompt template
    let processedPrompt = matchedCommand.prompt;

    // Replace template variables
    if (context) {
      processedPrompt = processedPrompt.replace(/\{\{pageContent\}\}/g, context.pageContent || "");
      processedPrompt = processedPrompt.replace(/\{\{pageTitle\}\}/g, context.pageTitle || "");
      processedPrompt = processedPrompt.replace(/\{\{pageUrl\}\}/g, context.pageUrl || "");
      processedPrompt = processedPrompt.replace(/\{\{userInput\}\}/g, context.userInput || "");
    }

    return processedPrompt;
  }

  /**
   * Check if the input is a custom command
   * @param input User input (with or without @ prefix)
   * @returns Whether it's a custom command
   */
  static async isCustomCommand(input: string): Promise<boolean> {
    const commands = await CustomCommandService.getEnabledCommands();
    const builtInCommands = BUILT_IN_COMMANDS;
    const allCommands = [...commands, ...builtInCommands];

    // Normalize input for matching (handle both with and without @ prefix)
    const normalizedInput = input.startsWith("@") ? input : `@${input}`;
    const normalizedInputWithoutAt = input.startsWith("@") ? input.slice(1) : input;

    return allCommands.some((cmd) => {
      const cmdNormalized = cmd.command.startsWith("@") ? cmd.command : `@${cmd.command}`;
      const cmdWithoutAt = cmd.command.startsWith("@") ? cmd.command.slice(1) : cmd.command;
      // Match if either format matches
      return (
        cmd.command === input ||
        cmdNormalized === normalizedInput ||
        cmdWithoutAt === normalizedInputWithoutAt
      );
    });
  }

  /**
   * Get command suggestion list (for autocomplete)
   * @param input Current input
   * @param maxResults Maximum number of results
   * @returns List of suggestions
   */
  static async getSuggestions(input: string, maxResults = 4): Promise<CustomCommand[]> {
    const suggestions = await CustomCommandService.searchCommands(input);
    return suggestions.slice(0, maxResults);
  }

  /**
   * Calculate match score between search term and command
   * @param searchTerm The search term (without prefix)
   * @param commandName The command name (without prefix)
   * @param description The command description
   * @returns Match score (higher is better)
   */
  private static calculateMatchScore(
    searchTerm: string,
    commandName: string,
    description: string,
  ): number {
    if (!searchTerm) {
      return 1; // If no search term, all commands match equally
    }

    // Exact match gets highest score
    if (commandName === searchTerm) {
      return 100;
    }

    // Command starts with search term
    if (commandName.startsWith(searchTerm)) {
      return 50;
    }

    // Command contains search term
    if (commandName.includes(searchTerm)) {
      return 25;
    }

    // Description contains search term
    if (description.includes(searchTerm)) {
      return 10;
    }

    return 0; // No match
  }
}
