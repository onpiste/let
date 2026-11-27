import { t } from "@onpiste/i18n";
import { createLogger } from "@onpiste/logger";
import { type ProviderConfig, speechToTextModelStore } from "@onpiste/storage";
import OpenAI from "openai";

const logger = createLogger("SpeechToText");

/**
 * Speech to text service using OpenAI-compatible API for Google Gemini
 * This replaces the LangChain-based implementation with direct OpenAI SDK usage
 */
export class SpeechToTextService {
  private client: OpenAI;
  private modelName: string;

  private constructor(client: OpenAI, modelName: string) {
    this.client = client;
    this.modelName = modelName;
  }

  static async create(providers: Record<string, ProviderConfig>): Promise<SpeechToTextService> {
    try {
      const config = await speechToTextModelStore.getSpeechToTextModel();

      if (!config?.provider || !config?.modelName) {
        throw new Error(t("chat_stt_model_notFound"));
      }

      const provider = providers[config.provider];
      logger.info("Found provider for speech-to-text:", provider ? "yes" : "no", provider?.type);

      if (!provider || provider.type !== "gemini") {
        throw new Error(t("chat_stt_model_notFound"));
      }

      // Use OpenAI SDK with Google's OpenAI-compatible endpoint
      const client = new OpenAI({
        apiKey: provider.apiKey,
        baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
        dangerouslyAllowBrowser: true,
      });

      logger.info(`Speech-to-text service created with model: ${config.modelName}`);
      return new SpeechToTextService(client, config.modelName);
    } catch (error) {
      logger.error("Failed to create speech-to-text service:", error);
      throw error;
    }
  }

  async transcribeAudio(base64Audio: string): Promise<string> {
    try {
      logger.info("Starting audio transcription...");

      // Create transcription request using OpenAI chat completions API
      // with multimodal content (audio)
      const response = await this.client.chat.completions.create({
        model: this.modelName,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Transcribe this audio. Return only the transcribed text without any additional formatting or explanations.",
              },
              {
                type: "input_audio" as any, // Google's OpenAI-compatible API uses input_audio
                input_audio: {
                  data: base64Audio,
                  format: "webm",
                },
              } as any,
            ],
          },
        ],
        temperature: 0.1,
        top_p: 0.8,
      });

      const transcribedText = response.choices[0]?.message?.content?.trim() ?? "";
      logger.info("Audio transcription completed:", transcribedText);

      return transcribedText;
    } catch (error) {
      logger.error("Failed to transcribe audio:", error);
      throw new Error(
        `Speech transcription failed: ${error instanceof Error ? error.message : "Unknown error"}`,
      );
    }
  }
}
