import { t } from "@onpiste/i18n";
import { AgentNameEnum } from "@onpiste/storage";

/**
 * Check if a model is an OpenAI reasoning model (O-series or GPT-5 models)
 */
export function isOpenAIReasoningModel(modelName: string): boolean {
  // Extract the model name without provider prefix if present
  let modelNameWithoutProvider = modelName;
  if (modelName.includes(">")) {
    // Handle "provider>model" format
    modelNameWithoutProvider = modelName.split(">")[1];
  }
  if (modelNameWithoutProvider.startsWith("openai/")) {
    modelNameWithoutProvider = modelNameWithoutProvider.substring(7);
  }
  return (
    modelNameWithoutProvider.startsWith("o") ||
    (modelNameWithoutProvider.startsWith("gpt-5") &&
      !modelNameWithoutProvider.startsWith("gpt-5-chat"))
  );
}

/**
 * Check if a model is an Anthropic Opus model
 */
export function isAnthropicOpusModel(modelName: string): boolean {
  // Extract the model name without provider prefix if present
  let modelNameWithoutProvider = modelName;

  if (modelName.includes(">")) {
    // Handle "provider>model" format
    modelNameWithoutProvider = modelName.split(">")[1];
  }

  // Check if the model starts with 'claude-opus'
  return modelNameWithoutProvider.startsWith("claude-opus");
}

/**
 * Get the description for an agent type
 */
export function getAgentDescription(agentName: AgentNameEnum): string {
  switch (agentName) {
    case AgentNameEnum.Navigator:
      return t("options_models_agents_navigator");
    case AgentNameEnum.Planner:
      return t("options_models_agents_planner");
    case AgentNameEnum.Summary:
      return t("options_models_agents_summary");
    default:
      return "";
  }
}
