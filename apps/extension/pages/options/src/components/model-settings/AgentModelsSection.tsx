import { t } from "@onpiste/i18n";
import { AgentNameEnum } from "@onpiste/storage";
import { getAgentDescription, isAnthropicOpusModel, isOpenAIReasoningModel } from "./utils";

export interface AgentModelsSectionProps {
  isDarkMode: boolean;
  selectedModels: Record<AgentNameEnum, string>;
  modelParameters: Record<AgentNameEnum, { temperature: number; topP: number }>;
  reasoningEffort: Record<AgentNameEnum, "minimal" | "low" | "medium" | "high" | undefined>;
  availableModels: Array<{ provider: string; providerName: string; model: string }>;
  onModelChange: (agentName: AgentNameEnum, modelValue: string) => void;
  onParameterChange: (
    agentName: AgentNameEnum,
    paramName: "temperature" | "topP",
    value: number,
  ) => void;
  onReasoningEffortChange: (
    agentName: AgentNameEnum,
    value: "minimal" | "low" | "medium" | "high",
  ) => void;
}

export const AgentModelsSection = ({
  isDarkMode,
  selectedModels,
  modelParameters,
  reasoningEffort,
  availableModels,
  onModelChange,
  onParameterChange,
  onReasoningEffortChange,
}: AgentModelsSectionProps) => {
  const renderModelSelect = (agentName: AgentNameEnum) => (
    <div className={`rounded-lg border ${isDarkMode ? "border-gray-700" : "border-gray-200"} p-4`}>
      <h3 className={`mb-2 text-lg font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>
        {agentName.charAt(0).toUpperCase() + agentName.slice(1)}
      </h3>
      <p className={`mb-4 text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
        {getAgentDescription(agentName)}
      </p>

      <div className="space-y-4">
        {/* Model Selection */}
        <div className="flex items-center">
          <label
            htmlFor={`${agentName}-model`}
            className={`w-24 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
          >
            {t("options_models_labels_model")}
          </label>
          <select
            id={`${agentName}-model`}
            className={`flex-1 rounded-md border text-sm ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            disabled={availableModels.length === 0}
            value={selectedModels[agentName] || ""}
            onChange={(e) => onModelChange(agentName, e.target.value)}
          >
            <option key="default" value="">
              {t("options_models_chooseModel")}
            </option>
            {availableModels.map(({ provider, providerName, model }) => (
              <option key={`${provider}>${model}`} value={`${provider}>${model}`}>
                {`${providerName} > ${model}`}
              </option>
            ))}
          </select>
        </div>

        {/* Temperature Slider - Only show for non-reasoning models */}
        {selectedModels[agentName] && !isOpenAIReasoningModel(selectedModels[agentName]) && (
          <div className="flex items-center">
            <label
              htmlFor={`${agentName}-temperature`}
              className={`w-24 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {t("options_models_labels_temperature")}
            </label>
            <div className="flex flex-1 items-center space-x-2">
              <input
                id={`${agentName}-temperature`}
                type="range"
                min="0"
                max="2"
                step="0.01"
                value={modelParameters[agentName].temperature}
                onChange={(e) =>
                  onParameterChange(agentName, "temperature", Number.parseFloat(e.target.value))
                }
                style={{
                  background: `linear-gradient(to right, ${isDarkMode ? "#3b82f6" : "#60a5fa"} 0%, ${isDarkMode ? "#3b82f6" : "#60a5fa"} ${(modelParameters[agentName].temperature / 2) * 100}%, ${isDarkMode ? "#475569" : "#cbd5e1"} ${(modelParameters[agentName].temperature / 2) * 100}%, ${isDarkMode ? "#475569" : "#cbd5e1"} 100%)`,
                }}
                className={`flex-1 ${isDarkMode ? "accent-blue-500" : "accent-blue-400"} h-1 appearance-none rounded-full`}
              />
              <div className="flex items-center space-x-2">
                <span className={`w-12 text-sm ${isDarkMode ? "text-gray-300" : "text-gray-600"}`}>
                  {modelParameters[agentName].temperature.toFixed(2)}
                </span>
                <input
                  type="number"
                  min="0"
                  max="2"
                  step="0.01"
                  value={modelParameters[agentName].temperature}
                  onChange={(e) => {
                    const value = Number.parseFloat(e.target.value);
                    if (!Number.isNaN(value) && value >= 0 && value <= 2) {
                      onParameterChange(agentName, "temperature", value);
                    }
                  }}
                  className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200 focus:border-blue-100 focus:ring-2 focus:ring-blue-800" : "border-gray-300 bg-white text-gray-700 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"} px-2 py-1 text-sm`}
                  aria-label={`${agentName} temperature number input`}
                />
              </div>
            </div>
          </div>
        )}

        {/* Top P Slider - Only show for non-reasoning models */}
        {selectedModels[agentName] &&
          !isOpenAIReasoningModel(selectedModels[agentName]) &&
          !isAnthropicOpusModel(selectedModels[agentName]) && (
            <div className="flex items-center">
              <label
                htmlFor={`${agentName}-topP`}
                className={`w-24 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_models_labels_topP")}
              </label>
              <div className="flex flex-1 items-center space-x-2">
                <input
                  id={`${agentName}-topP`}
                  type="range"
                  min="0"
                  max="1"
                  step="0.001"
                  value={modelParameters[agentName].topP}
                  onChange={(e) =>
                    onParameterChange(agentName, "topP", Number.parseFloat(e.target.value))
                  }
                  style={{
                    background: `linear-gradient(to right, ${isDarkMode ? "#3b82f6" : "#60a5fa"} 0%, ${isDarkMode ? "#3b82f6" : "#60a5fa"} ${modelParameters[agentName].topP * 100}%, ${isDarkMode ? "#475569" : "#cbd5e1"} ${modelParameters[agentName].topP * 100}%, ${isDarkMode ? "#475569" : "#cbd5e1"} 100%)`,
                  }}
                  className={`flex-1 ${isDarkMode ? "accent-blue-500" : "accent-blue-400"} h-1 appearance-none rounded-full`}
                />
                <div className="flex items-center space-x-2">
                  <span
                    className={`w-12 text-sm ${isDarkMode ? "text-gray-300" : "text-gray-600"}`}
                  >
                    {modelParameters[agentName].topP.toFixed(3)}
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.001"
                    value={modelParameters[agentName].topP}
                    onChange={(e) => {
                      const value = Number.parseFloat(e.target.value);
                      if (!Number.isNaN(value) && value >= 0 && value <= 1) {
                        onParameterChange(agentName, "topP", value);
                      }
                    }}
                    className={`w-20 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200 focus:border-blue-100 focus:ring-2 focus:ring-blue-800" : "border-gray-300 bg-white text-gray-700 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"} px-2 py-1 text-sm`}
                    aria-label={`${agentName} top P number input`}
                  />
                </div>
              </div>
            </div>
          )}

        {/* Reasoning Effort Selector (only for O-series models) */}
        {selectedModels[agentName] && isOpenAIReasoningModel(selectedModels[agentName]) && (
          <div className="flex items-center">
            <label
              htmlFor={`${agentName}-reasoning-effort`}
              className={`w-24 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {t("options_models_labels_reasoning")}
            </label>
            <div className="flex flex-1 items-center space-x-2">
              <select
                id={`${agentName}-reasoning-effort`}
                value={
                  reasoningEffort[agentName] ||
                  (agentName === AgentNameEnum.Planner ? "low" : "minimal")
                }
                onChange={(e) =>
                  onReasoningEffortChange(
                    agentName,
                    e.target.value as "minimal" | "low" | "medium" | "high",
                  )
                }
                className={`flex-1 rounded-md border text-sm ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
              >
                <option value="minimal">Minimal</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`rounded-lg border ${isDarkMode ? "border-slate-700" : "border-blue-100"} p-6 text-left shadow-sm`}
    >
      <h2 className={`mb-4 text-left text-xl  ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
        {t("options_models_selection_header")}
      </h2>
      <div className="space-y-4">
        {[AgentNameEnum.Planner, AgentNameEnum.Navigator, AgentNameEnum.Summary].map(
          (agentName) => (
            <div key={agentName}>{renderModelSelect(agentName)}</div>
          ),
        )}
      </div>
    </div>
  );
};
