import { t } from "@onpiste/i18n";
import { llmProviderModelNames, type ProviderConfig, ProviderTypeEnum } from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import type { KeyboardEvent } from "react";

export interface ProviderCardProps {
  providerId: string;
  providerConfig: ProviderConfig;
  isDarkMode: boolean;
  isModified: boolean;
  isFromStorage: boolean;
  nameErrors: Record<string, string>;
  visibleApiKeys: Record<string, boolean>;
  newModelInputs: Record<string, string>;
  onApiKeyChange: (provider: string, apiKey: string, baseUrl?: string) => void;
  onNameChange: (provider: string, name: string) => void;
  onAddModel: (provider: string, model: string) => void;
  onRemoveModel: (provider: string, model: string) => void;
  onSave: (provider: string) => void;
  onDelete: (provider: string) => void;
  onCancel: (provider: string) => void;
  onToggleApiKeyVisibility: (provider: string) => void;
  onAzureDeploymentAdd: (provider: string, deployment: string) => void;
  onAzureDeploymentRemove: (provider: string, deployment: string) => void;
  onAzureApiVersionChange: (provider: string, version: string) => void;
  onNewModelInputChange: (provider: string, value: string) => void;
  getButtonProps: (provider: string) => {
    variant: "default" | "destructive";
    disabled: boolean;
    children: string;
  };
  isLastItem: boolean;
}

export const ProviderCard = ({
  providerId,
  providerConfig,
  isDarkMode,
  isModified,
  isFromStorage,
  nameErrors,
  visibleApiKeys,
  newModelInputs,
  onApiKeyChange,
  onNameChange,
  onAddModel,
  onRemoveModel,
  onSave,
  onDelete,
  onCancel,
  onToggleApiKeyVisibility,
  onAzureDeploymentAdd,
  onAzureDeploymentRemove,
  onAzureApiVersionChange,
  onNewModelInputChange,
  getButtonProps,
  isLastItem,
}: ProviderCardProps) => {
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, provider: string) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const value = newModelInputs[provider] || "";
      onAddModel(provider, value);
    }
  };

  const buttonProps = getButtonProps(providerId);

  return (
    <div
      key={providerId}
      id={`provider-${providerId}`}
      className={`space-y-4 ${isModified && !isFromStorage ? `rounded-lg border p-4 ${isDarkMode ? "border-blue-700 bg-slate-700" : "border-blue-200 bg-blue-50/70"}` : ""}`}
    >
      <div className="flex items-center justify-between">
        <h3 className={`text-lg font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}>
          {providerConfig.name || providerId}
        </h3>
        <div className="flex space-x-2">
          {/* Show Cancel button for newly added providers */}
          {isModified && !isFromStorage && (
            <Button variant="secondary" onClick={() => onCancel(providerId)}>
              {t("options_models_providers_btnCancel")}
            </Button>
          )}
          <Button
            variant={buttonProps.variant}
            disabled={buttonProps.disabled}
            onClick={() =>
              isFromStorage && !isModified ? onDelete(providerId) : onSave(providerId)
            }
          >
            {buttonProps.children}
          </Button>
        </div>
      </div>

      {/* Show message for newly added providers */}
      {isModified && !isFromStorage && (
        <div className={`mb-2 text-sm ${isDarkMode ? "text-teal-300" : "text-teal-700"}`}>
          <p>{t("options_models_providers_setupInstructions")}</p>
        </div>
      )}

      <div className="space-y-3">
        {/* Name input (only for custom_openai) - moved to top for prominence */}
        {providerConfig.type === ProviderTypeEnum.CustomOpenAI && (
          <div className="flex flex-col">
            <div className="flex items-center">
              <label
                htmlFor={`${providerId}-name`}
                className={`w-20 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {t("options_models_providers_custom_name")}
              </label>
              <input
                id={`${providerId}-name`}
                type="text"
                placeholder={t("options_models_providers_custom_name_placeholder")}
                value={providerConfig.name || ""}
                onChange={(e) => {
                  onNameChange(providerId, e.target.value);
                }}
                className={`flex-1 rounded-md border p-2 text-sm ${
                  nameErrors[providerId]
                    ? isDarkMode
                      ? "border-red-700 bg-slate-700 text-gray-200 focus:border-red-600 focus:ring-2 focus:ring-red-900"
                      : "border-red-300 bg-gray-50 focus:border-red-400 focus:ring-2 focus:ring-red-200"
                    : isDarkMode
                      ? "border-blue-700 bg-slate-700 text-gray-200 focus:border-blue-600 focus:ring-2 focus:ring-blue-900"
                      : "border-blue-300 bg-gray-50 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"
                } outline-none`}
              />
            </div>
            {nameErrors[providerId] ? (
              <p className={`ml-20 mt-1 text-xs ${isDarkMode ? "text-red-400" : "text-red-500"}`}>
                {nameErrors[providerId]}
              </p>
            ) : (
              <p className={`ml-20 mt-1 text-xs ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_models_providers_custom_name_desc")}
              </p>
            )}
          </div>
        )}

        {/* API Key input with label */}
        <div className="flex items-center">
          <label
            htmlFor={`${providerId}-api-key`}
            className={`w-20 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
          >
            {t("options_models_providers_apiKey")}
            {/* Show asterisk only if required */}
            {providerConfig.type !== ProviderTypeEnum.CustomOpenAI &&
            providerConfig.type !== ProviderTypeEnum.Ollama
              ? "*"
              : ""}
          </label>
          <div className="relative flex-1">
            <input
              id={`${providerId}-api-key`}
              type="password"
              placeholder={
                providerConfig.type === ProviderTypeEnum.CustomOpenAI
                  ? t("options_models_providers_apiKey_placeholder_optional")
                  : providerConfig.type === ProviderTypeEnum.Ollama
                    ? t("options_models_providers_apiKey_placeholder_ollama")
                    : t("options_models_providers_apiKey_placeholder_required")
              }
              value={providerConfig.apiKey || ""}
              onChange={(e) => onApiKeyChange(providerId, e.target.value, providerConfig.baseUrl)}
              className={`w-full rounded-md border text-sm ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200 focus:border-blue-100 focus:ring-2 focus:ring-blue-800" : "border-gray-300 bg-white text-gray-700 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"} p-2 outline-none`}
            />
            {/* Show eye button only for newly added providers */}
            {isModified && !isFromStorage && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute right-2 top-1/2 -translate-y-1/2"
                onClick={() => onToggleApiKeyVisibility(providerId)}
                aria-label={
                  visibleApiKeys[providerId]
                    ? t("options_models_providers_apiKey_hide")
                    : t("options_models_providers_apiKey_show")
                }
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-5"
                  aria-hidden="true"
                >
                  <title>
                    {visibleApiKeys[providerId]
                      ? t("options_models_providers_apiKey_hide")
                      : t("options_models_providers_apiKey_show")}
                  </title>
                  {visibleApiKeys[providerId] ? (
                    <>
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                      <line x1="2" y1="22" x2="22" y2="2" />
                    </>
                  ) : (
                    <>
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                    </>
                  )}
                </svg>
              </Button>
            )}
          </div>
        </div>

        {/* Display API key for newly added providers only when visible */}
        {isModified && !isFromStorage && visibleApiKeys[providerId] && providerConfig.apiKey && (
          <div className="ml-20 mt-1">
            <p
              className={`break-words font-mono text-sm ${isDarkMode ? "text-emerald-400" : "text-emerald-600"}`}
            >
              {providerConfig.apiKey}
            </p>
          </div>
        )}

        {/* Base URL input (for custom_openai, ollama, azure_openai, openrouter, and llama) */}
        {(providerConfig.type === ProviderTypeEnum.CustomOpenAI ||
          providerConfig.type === ProviderTypeEnum.Ollama ||
          providerConfig.type === ProviderTypeEnum.AzureOpenAI ||
          providerConfig.type === ProviderTypeEnum.OpenRouter ||
          providerConfig.type === ProviderTypeEnum.Llama) && (
          <div className="flex flex-col">
            <div className="flex items-center">
              <label
                htmlFor={`${providerId}-base-url`}
                className={`w-20 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {/* Adjust Label based on provider */}
                {providerConfig.type === ProviderTypeEnum.AzureOpenAI
                  ? t("options_models_providers_endpoint")
                  : t("options_models_providers_baseUrl")}
                {/* Show asterisk only if required */}
                {/* OpenRouter has a default, so not strictly required, but needed for save button */}
                {providerConfig.type === ProviderTypeEnum.CustomOpenAI ||
                providerConfig.type === ProviderTypeEnum.AzureOpenAI
                  ? "*"
                  : ""}
              </label>
              <input
                id={`${providerId}-base-url`}
                type="text"
                placeholder={
                  providerConfig.type === ProviderTypeEnum.CustomOpenAI
                    ? t("options_models_providers_placeholders_baseUrl_custom")
                    : providerConfig.type === ProviderTypeEnum.AzureOpenAI
                      ? t("options_models_providers_placeholders_baseUrl_azure")
                      : providerConfig.type === ProviderTypeEnum.OpenRouter
                        ? t("options_models_providers_placeholders_baseUrl_openrouter")
                        : providerConfig.type === ProviderTypeEnum.Llama
                          ? t("options_models_providers_placeholders_baseUrl_llama")
                          : t("options_models_providers_placeholders_baseUrl_ollama")
                }
                value={providerConfig.baseUrl || ""}
                onChange={(e) =>
                  onApiKeyChange(providerId, providerConfig.apiKey || "", e.target.value)
                }
                className={`flex-1 rounded-md border text-sm ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200 focus:border-blue-100 focus:ring-2 focus:ring-blue-800" : "border-gray-300 bg-white text-gray-700 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"} p-2 outline-none`}
              />
            </div>
          </div>
        )}

        {/* Azure Deployment Name input as tags/chips like OpenRouter models */}
        {(providerConfig.type as ProviderTypeEnum) === ProviderTypeEnum.AzureOpenAI && (
          <div className="flex items-start">
            <label
              htmlFor={`${providerId}-azure-deployment`}
              className={`w-20 pt-2 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {t("options_models_providers_deployment")}*
            </label>
            <div className="flex-1 space-y-2">
              <div
                className={`flex min-h-[42px] flex-wrap items-center gap-2 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} p-2`}
              >
                {/* Show azure deployments */}
                {(providerConfig.azureDeploymentNames || []).length > 0
                  ? (providerConfig.azureDeploymentNames || []).map((deploymentName: string) => (
                      <div
                        key={deploymentName}
                        className={`flex items-center rounded-full ${isDarkMode ? "bg-blue-900 text-blue-100" : "bg-blue-100 text-blue-800"} px-2 py-1 text-sm`}
                      >
                        <span>{deploymentName}</span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="ml-1 h-auto p-0 font-bold"
                          onClick={() => onAzureDeploymentRemove(providerId, deploymentName)}
                          aria-label={`Remove ${deploymentName}`}
                        >
                          ×
                        </Button>
                      </div>
                    ))
                  : null}
                <input
                  id={`${providerId}-azure-deployment-input`}
                  type="text"
                  placeholder={t("options_models_providers_placeholders_azureDeployment")}
                  value={newModelInputs[providerId] || ""}
                  onChange={(e) => onNewModelInputChange(providerId, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      const value = newModelInputs[providerId] || "";
                      if (value.trim()) {
                        onAzureDeploymentAdd(providerId, value.trim());
                      }
                    }
                  }}
                  className={`min-w-[150px] flex-1 border-none text-sm ${isDarkMode ? "bg-transparent text-gray-200" : "bg-transparent text-gray-700"} p-1 outline-none`}
                />
              </div>
              <p className={`mt-1 text-xs ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                {t("options_models_providers_deployment_desc")}
              </p>
            </div>
          </div>
        )}

        {/* NEW: Azure API Version input */}
        {(providerConfig.type as ProviderTypeEnum) === ProviderTypeEnum.AzureOpenAI && (
          <div className="flex items-center">
            <label
              htmlFor={`${providerId}-azure-version`}
              className={`w-20 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {t("options_models_providers_apiVersion")}*
            </label>
            <input
              id={`${providerId}-azure-version`}
              type="text"
              placeholder={t("options_models_providers_placeholders_azureApiVersion")}
              value={providerConfig.azureApiVersion || ""}
              onChange={(e) => onAzureApiVersionChange(providerId, e.target.value)}
              className={`flex-1 rounded-md border text-sm ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200 focus:border-blue-100 focus:ring-2 focus:ring-blue-800" : "border-gray-300 bg-white text-gray-700 focus:border-blue-400 focus:ring-2 focus:ring-blue-200"} p-2 outline-none`}
            />
          </div>
        )}

        {/* Models input section (for non-Azure providers) */}
        {(providerConfig.type as ProviderTypeEnum) !== ProviderTypeEnum.AzureOpenAI && (
          <div className="flex items-start">
            <label
              htmlFor={`${providerId}-models-label`}
              className={`w-20 pt-2 text-sm font-medium ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
            >
              {t("options_models_providers_models")}
            </label>
            <div className="flex-1 space-y-2">
              {/* Conditional UI for OpenRouter */}
              {(providerConfig.type as ProviderTypeEnum) === ProviderTypeEnum.OpenRouter ? (
                <>
                  <div
                    className={`flex min-h-[42px] flex-wrap items-center gap-2 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} p-2`}
                  >
                    {providerConfig.modelNames && providerConfig.modelNames.length > 0 ? (
                      providerConfig.modelNames.map((model) => (
                        <div
                          key={model}
                          className={`flex items-center rounded-full ${isDarkMode ? "bg-blue-900 text-blue-100" : "bg-blue-100 text-blue-800"} px-2 py-1 text-sm`}
                        >
                          <span>{model}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="ml-1 h-auto p-0 font-bold"
                            onClick={() => onRemoveModel(providerId, model)}
                            aria-label={`Remove ${model}`}
                          >
                            ×
                          </Button>
                        </div>
                      ))
                    ) : (
                      <span className={`text-xs ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                        {t("options_models_providers_models_openrouter_empty")}
                      </span>
                    )}
                    <input
                      id={`${providerId}-models-input`}
                      type="text"
                      placeholder=""
                      value={newModelInputs[providerId] || ""}
                      onChange={(e) => onNewModelInputChange(providerId, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, providerId)}
                      className={`min-w-[150px] flex-1 border-none text-sm ${isDarkMode ? "bg-transparent text-gray-200" : "bg-transparent text-gray-700"} p-1 outline-none`}
                    />
                  </div>
                  <p className={`mt-1 text-xs ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                    {t("options_models_providers_models_instructions")}
                  </p>
                </>
              ) : (
                /* Default Tag Input for other providers */
                <>
                  <div
                    className={`flex min-h-[42px] flex-wrap items-center gap-2 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700 text-gray-200" : "border-gray-300 bg-white text-gray-700"} p-2`}
                  >
                    {(() => {
                      const models =
                        providerConfig.modelNames !== undefined
                          ? providerConfig.modelNames
                          : llmProviderModelNames[
                              providerId as keyof typeof llmProviderModelNames
                            ] || [];
                      return models.map((model) => (
                        <div
                          key={model}
                          className={`flex items-center rounded-full ${isDarkMode ? "bg-blue-900 text-blue-100" : "bg-blue-100 text-blue-800"} px-2 py-1 text-sm`}
                        >
                          <span>{model}</span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="ml-1 h-auto p-0 font-bold"
                            onClick={() => onRemoveModel(providerId, model)}
                            aria-label={`Remove ${model}`}
                          >
                            ×
                          </Button>
                        </div>
                      ));
                    })()}
                    <input
                      id={`${providerId}-models-input`}
                      type="text"
                      placeholder=""
                      value={newModelInputs[providerId] || ""}
                      onChange={(e) => onNewModelInputChange(providerId, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(e, providerId)}
                      className={`min-w-[150px] flex-1 border-none text-sm ${isDarkMode ? "bg-transparent text-gray-200" : "bg-transparent text-gray-700"} p-1 outline-none`}
                    />
                  </div>
                  <p className={`mt-1 text-xs ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}>
                    {t("options_models_providers_models_instructions")}
                  </p>
                </>
              )}
              {/* === END: Conditional UI === */}
            </div>
          </div>
        )}

        {/* Ollama reminder at the bottom of the section */}
        {providerConfig.type === ProviderTypeEnum.Ollama && (
          <div
            className={`mt-4 rounded-md border ${isDarkMode ? "border-slate-600 bg-slate-700" : "border-blue-100 bg-blue-50"} p-3`}
          >
            <p className={`text-sm ${isDarkMode ? "text-gray-200" : "text-gray-700"}`}>
              <strong>
                {" "}
                <code
                  className={`rounded italic ${isDarkMode ? "bg-slate-600 px-1 py-0.5" : "bg-blue-100 px-1 py-0.5"}`}
                >
                  OLLAMA_ORIGINS=chrome-extension://*
                </code>{" "}
              </strong>
              {t("options_models_providers_ollama_reminder")}
              <a
                href="https://github.com/ollama/ollama/blob/main/docs/faq.md#how-can-i-allow-additional-web-origins-to-access-ollama"
                target="_blank"
                rel="noopener noreferrer"
                className={`ml-1 ${isDarkMode ? "text-blue-400 hover:text-blue-300" : "text-blue-600 hover:text-blue-800"}`}
              >
                {t("options_models_providers_ollama_learnMore")}
              </a>
            </p>
          </div>
        )}
      </div>

      {/* Add divider except for the last item */}
      {!isLastItem && (
        <div className={`mt-4 border-t ${isDarkMode ? "border-gray-700" : "border-gray-200"}`} />
      )}
    </div>
  );
};
