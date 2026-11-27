/**
 * Summary agent prompt
 *
 * This version uses native message types instead of LangChain.
 */

import type { AgentContext } from "@src/background/agent/types";
import {
  createHumanMessage,
  createSystemMessage,
  type HumanMessage,
  type SystemMessage,
} from "../messages/types";
import { BasePrompt } from "./base";
import { summarySystemPromptTemplate } from "./templates/summary";

export class SummaryPrompt extends BasePrompt {
  private languageCode: string;

  constructor(languageCode: string = "en-US") {
    super();
    this.languageCode = languageCode;
  }

  getSystemMessage(): SystemMessage {
    // Map language codes to readable language names
    const languageMap: Record<string, string> = {
      "zh-CN": "中文 (简体)",
      "en-US": "English",
      "ja-JP": "日本語",
      "ko-KR": "한국어",
      "es-ES": "Español",
      "fr-FR": "Français",
      "de-DE": "Deutsch",
      "it-IT": "Italiano",
      "pt-BR": "Português (Brasil)",
      "ru-RU": "Русский",
      "ar-SA": "العربية",
    };

    const language = languageMap[this.languageCode] || "English";

    // Add language instruction to the prompt
    const promptWithLanguage = `${summarySystemPromptTemplate}\n\n# IMPORTANT: Respond entirely in ${language}. All content including Main Summary, Key Points, and Main Topics must be written in ${language}.`;

    return createSystemMessage(promptWithLanguage);
  }

  async getUserMessage(_context: AgentContext): Promise<HumanMessage> {
    return createHumanMessage("");
  }
}
