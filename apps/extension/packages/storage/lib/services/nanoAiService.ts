// Chrome Nano AI Service
// This service provides integration with Chrome's built-in Gemini Nano AI

import { generalSettingsStore } from "../unified/appSettings";
import { getDefaultSummaryPrompt } from "../utils/summaryPrompts";

export interface NanoAiSession {
  prompt: (prompt: string) => Promise<string>;
  promptStreaming: (prompt: string) => AsyncIterable<string>;
  destroy: () => void;
}

export interface NanoAiParams {
  temperature?: number;
  topK?: number;
  initialPrompts?: Array<{ role: string; content: string }>;
}

// Helper function to get the appropriate prompt based on user settings
function getPromptForSummary(customPrompt?: string): string {
  // If custom prompt is provided, use it directly
  if (customPrompt?.trim()) {
    return customPrompt.trim();
  }

  // Fall back to default prompt
  return getDefaultSummaryPrompt();
}

export class NanoAiService {
  private session: NanoAiSession | null = null;

  /**
   * Check if Chrome Nano AI is available
   */
  static isAvailable(): boolean {
    return typeof window !== "undefined" && "LanguageModel" in window;
  }

  /**
   * Check the availability status of the LanguageModel
   * Returns the availability status string from Chrome's LanguageModel API
   * Possible values: "readily-available" | "downloadable" | "downloading" | "unavailable" | etc.
   * Reference: https://developer.chrome.com/docs/ai/prompt-api
   */
  static async checkAvailability(): Promise<string> {
    if (!NanoAiService.isAvailable()) {
      throw new Error("Chrome Nano AI is not available");
    }
    try {
      const availability = await (window as any).LanguageModel.availability();
      // The availability object has a 'status' property
      return availability || "unavailable";
    } catch (error) {
      console.error("Failed to check LanguageModel availability:", error);
      return "unavailable";
    }
  }

  /**
   * Get default parameters for the LanguageModel
   */
  static async getDefaultParams(): Promise<any> {
    if (!NanoAiService.isAvailable()) {
      throw new Error("Chrome Nano AI is not available");
    }
    return (window as any).LanguageModel.params();
  }

  /**
   * Create a new AI session
   * Note: This must be called within a user gesture context (e.g., button click handler)
   * to avoid NotAllowedError when model availability is "downloading" or "downloadable"
   *
   * Reference: https://developer.chrome.com/docs/ai/prompt-api
   * "To determine if the model is ready to use, call LanguageModel.availability()"
   * "To trigger the download and instantiate the language model, check for user activation.
   * Then, call the create() function."
   */
  async createSession(params: NanoAiParams = {}): Promise<NanoAiSession> {
    if (!NanoAiService.isAvailable()) {
      throw new Error(
        "Chrome Nano AI is not available. Please ensure you are using Chrome 138+ and have enabled the AI features.",
      );
    }

    // Check availability first as per Chrome documentation
    // Reference: https://developer.chrome.com/docs/ai/prompt-api
    const availability = await NanoAiService.checkAvailability();

    // Handle different availability statuses
    if (availability === "unavailable") {
      throw new Error(
        "Chrome Nano AI model is not available. Please check your Chrome settings and ensure AI features are enabled.",
      );
    }

    if (availability === "downloading") {
      throw new Error(
        "Chrome Nano AI model is currently downloading. Please wait for the download to complete, then click the button again.",
      );
    }

    if (availability === "downloadable") {
      throw new Error(
        "Chrome Nano AI model needs to be downloaded. Please click the button again to initiate the download (this requires a user gesture).",
      );
    }

    // Only proceed if model is available (readily-available or other ready states)
    // According to docs: "if (available !== 'unavailable') { const session = await LanguageModel.create(); }"
    try {
      const defaultParams = await NanoAiService.getDefaultParams();
      const sessionParams = {
        temperature: params.temperature ?? defaultParams.defaultTemperature ?? 0.7,
        topK: params.topK ?? defaultParams.defaultTopK ?? 5,
        // Remove initialPrompts to avoid potential issues
        initialPrompts: params.initialPrompts ?? [],
      };

      const session = await (window as any).LanguageModel.create({
        ...sessionParams,
        monitor(m: any) {
          m.addEventListener("downloadprogress", (e: any) => {});
        },
      });
      this.session = session;
      return session;
    } catch (error: any) {
      console.error("Failed to create Nano AI session:", error);

      // Handle NotAllowedError specifically - Chrome requires user gesture
      if (error?.name === "NotAllowedError" || error?.message?.includes("user gesture")) {
        // Re-check availability in case status changed
        let currentAvailability: string;
        try {
          currentAvailability = await NanoAiService.checkAvailability();
        } catch {
          currentAvailability = availability; // Fall back to previous check
        }

        if (currentAvailability === "downloading") {
          throw new Error(
            "Chrome Nano AI model is currently downloading. Please wait for the download to complete, then click the button again.",
          );
        } else if (currentAvailability === "downloadable") {
          throw new Error(
            "Chrome Nano AI model needs to be downloaded. Please click the button again to initiate the download (this requires a user gesture).",
          );
        } else if (currentAvailability === "readily-available") {
          // Even when available, Chrome may require gesture in some contexts
          // This can happen if the gesture context was lost due to async operations
          throw new Error(
            "Chrome Nano AI requires a user gesture to initialize. Please click the button again to proceed.",
          );
        } else {
          // Unknown or unavailable status
          throw new Error(
            "Chrome Nano AI requires a user gesture to proceed. Please click the button again. If the issue persists, ensure Chrome AI features are enabled in your browser settings.",
          );
        }
      }

      throw new Error("Failed to initialize Chrome Nano AI. Please try again.");
    }
  }

  /**
   * Generate a summary of the current page content
   */
  async generatePageSummary(pageContent: string, customPrompt?: string): Promise<string> {
    const session = this.session || (await this.createSession());

    // Get the user's custom prompt from settings
    const settings = await generalSettingsStore.getSettings();
    const prompt = getPromptForSummary(customPrompt || settings.customSummaryPrompt);
    const fullPrompt = `${prompt}\n\nWeb page content:\n${pageContent}`;

    try {
      return await session.prompt(fullPrompt);
    } catch (error) {
      console.error("Failed to generate page summary:", error);
      const errorName = error instanceof Error ? error.name : "Error";
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate page summary: ${errorName}: ${errorMessage}`);
    }
  }

  /**
   * Generate a summary of the current page content with streaming
   */
  async *generatePageSummaryStreaming(
    pageContent: string,
    customPrompt?: string,
  ): AsyncIterable<string> {
    const session = this.session || (await this.createSession());

    // Get the user's custom prompt from settings
    const settings = await generalSettingsStore.getSettings();
    const prompt = getPromptForSummary(customPrompt || settings.customSummaryPrompt);
    const fullPrompt = `${prompt}\n\nWeb page content:\n${pageContent}`;

    try {
      let accumulatedContent = "";
      for await (const chunk of session.promptStreaming(fullPrompt)) {
        accumulatedContent += chunk;
        yield accumulatedContent;
      }
    } catch (error) {
      console.error("Failed to generate page summary with streaming:", error);
      const errorName = error instanceof Error ? error.name : "Error";
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to generate page summary: ${errorName}: ${errorMessage}`);
    }
  }

  /**
   * Ask a question about the current page content
   */
  async askQuestion(question: string, pageContent: string): Promise<string> {
    // Create a new session for each question to avoid session state issues
    const session = await this.createSession();

    // Get the user's preferred language from settings
    const settings = await generalSettingsStore.getSettings();

    const prompt = `You are a helpful AI assistant that can analyze web page content and answer questions. Please always respond in ${settings.defaultOutputLanguage === "zh-CN" ? "Chinese" : "the selected language"}.

Based on the following web page content, please answer this question in ${settings.defaultOutputLanguage === "zh-CN" ? "Chinese" : "the selected language"}: "${question}"

Web page content:
${pageContent}`;

    try {
      const result = await session.prompt(prompt);
      return result;
    } catch (error) {
      console.error("Failed to answer question:", error);
      const errorName = error instanceof Error ? error.name : "Error";
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to answer question: ${errorName}: ${errorMessage}`);
    } finally {
      // Clean up the session after use
      session.destroy();
    }
  }

  /**
   * Ask a question about the current page content with streaming
   */
  async *askQuestionStreaming(
    question: string,
    pageContent: string,
    signal?: AbortSignal,
  ): AsyncIterable<string> {
    // Check if request was aborted before starting
    if (signal?.aborted) {
      throw new Error("Request cancelled");
    }

    // Create a new session for each question to avoid session state issues
    const session = await this.createSession();

    // Get the user's preferred language from settings
    const settings = await generalSettingsStore.getSettings();

    const prompt = `Based on the following web page content, please answer this question in ${settings.defaultOutputLanguage === "zh-CN" ? "Chinese" : "the selected language"}: "${question}"\n\nWeb page content:\n${pageContent}`;

    try {
      let accumulatedContent = "";
      for await (const chunk of session.promptStreaming(prompt)) {
        // Check for abort signal on each chunk
        if (signal?.aborted) {
          throw new Error("Request cancelled");
        }

        accumulatedContent += chunk;
        yield accumulatedContent;
      }
    } catch (error) {
      // Re-throw cancellation errors
      if (error instanceof Error && error.message === "Request cancelled") {
        throw error;
      }

      console.error("Failed to answer question with streaming:", error);
      const errorName = error instanceof Error ? error.name : "Error";
      const errorMessage = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to answer question: ${errorName}: ${errorMessage}`);
    } finally {
      // Clean up the session after use
      session.destroy();
    }
  }

  /**
   * Destroy the current session
   */
  destroy(): void {
    if (this.session) {
      this.session.destroy();
      this.session = null;
    }
  }

  /**
   * Check if there's an active session
   */
  hasActiveSession(): boolean {
    return this.session !== null;
  }
}

// Global instance
export const nanoAiService = new NanoAiService();
