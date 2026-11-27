import { t } from "@onpiste/i18n";
import { type ProviderConfig, ProviderTypeEnum } from "@onpiste/storage";

export interface SpeechToTextSectionProps {
  isDarkMode: boolean;
  selectedSpeechToTextModel: string;
  availableModels: Array<{ provider: string; providerName: string; model: string }>;
  providers: Record<string, ProviderConfig>;
  onSpeechToTextModelChange: (modelValue: string) => void;
}

export const SpeechToTextSection = ({
  isDarkMode,
  selectedSpeechToTextModel,
  availableModels,
  providers,
  onSpeechToTextModelChange,
}: SpeechToTextSectionProps) => {
  return (
    <div
      className={`rounded-lg border ${isDarkMode ? "border-slate-700" : "border-blue-100"} p-6 text-left shadow-sm`}
    >
      <h2 className={`mb-4 text-left text-xl  ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
        {t("options_models_speechToText_header")}
      </h2>
      <p className={`mb-4 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
        {t("options_models_stt_desc")}
      </p>

      <div
        className={`rounded-lg border ${isDarkMode ? "border-gray-700" : "border-gray-200"} p-4`}
      >
        <div className="flex items-center">
          <label
            htmlFor="speech-to-text-model"
            className={`w-24 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
          >
            {t("options_models_labels_model")}
          </label>
          <select
            id="speech-to-text-model"
            className={`flex-1 rounded-md border text-sm ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} px-3 py-2`}
            value={selectedSpeechToTextModel}
            onChange={(e) => onSpeechToTextModelChange(e.target.value)}
          >
            <option value="">{t("options_models_chooseModel")}</option>
            {/* Filter available models to show only Gemini models */}
            {availableModels
              .filter(({ provider }) => {
                const providerConfig = providers[provider];
                return providerConfig?.type === ProviderTypeEnum.Gemini;
              })
              .map(({ provider, providerName, model }) => (
                <option key={`${provider}>${model}`} value={`${provider}>${model}`}>
                  {`${providerName} > ${model}`}
                </option>
              ))}
          </select>
        </div>
      </div>
    </div>
  );
};
