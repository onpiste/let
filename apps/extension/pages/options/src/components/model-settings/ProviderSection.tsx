import { t } from "@onpiste/i18n";
import {
  getDefaultDisplayNameFromProviderId,
  type ProviderConfig,
  ProviderTypeEnum,
} from "@onpiste/storage";
import { Button } from "@workspace/ui/components/button";
import { ProviderCard } from "./ProviderCard";

export interface ProviderSectionProps {
  isDarkMode: boolean;
  isAuthenticated: boolean;
  providers: Record<string, ProviderConfig>;
  modifiedProviders: Set<string>;
  providersFromStorage: Set<string>;
  nameErrors: Record<string, string>;
  visibleApiKeys: Record<string, boolean>;
  newModelInputs: Record<string, string>;
  isProviderSelectorOpen: boolean;
  sortedProviders: Array<[string, ProviderConfig]>;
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
  onProviderSelectorToggle: () => void;
  onProviderSelection: (providerType: string) => void;
  getButtonProps: (provider: string) => {
    variant: "default" | "destructive";
    disabled: boolean;
    children: string;
  };
}

export const ProviderSection = ({
  isDarkMode,
  isAuthenticated,
  modifiedProviders,
  providersFromStorage,
  nameErrors,
  visibleApiKeys,
  newModelInputs,
  isProviderSelectorOpen,
  sortedProviders,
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
  onProviderSelectorToggle,
  onProviderSelection,
  getButtonProps,
}: ProviderSectionProps) => {
  return (
    <div
      className={`rounded-lg border ${isDarkMode ? "border-slate-700" : "border-blue-100"} p-6 text-left shadow-sm`}
    >
      <div className="mb-4">
        <h2 className={`text-xl ${isDarkMode ? "text-gray-200" : "text-gray-800"}`}>
          {t("options_models_providers_header")}
          {isAuthenticated && (
            <span
              className={`ml-2 text-sm font-normal ${isDarkMode ? "text-gray-400" : "text-gray-500"}`}
            >
              ({t("options_models_providers_optional")})
            </span>
          )}
        </h2>
        {isAuthenticated && (
          <p className={`mt-2 text-sm ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
            {t("options_models_providers_optional_desc")}
          </p>
        )}
      </div>
      <div className="space-y-6">
        {sortedProviders.length === 0 ? (
          <div className="py-8 text-center text-gray-500">
            <p className="mb-4">{t("options_models_providers_notConfigured")}</p>
          </div>
        ) : (
          sortedProviders.map(([providerId, providerConfig], index) => {
            // Add type guard to satisfy TypeScript
            if (!providerConfig?.type) {
              console.warn(
                `Skipping rendering for providerId ${providerId} due to missing config or type`,
              );
              return null;
            }

            return (
              <ProviderCard
                key={providerId}
                providerId={providerId}
                providerConfig={providerConfig}
                isDarkMode={isDarkMode}
                isModified={modifiedProviders.has(providerId)}
                isFromStorage={providersFromStorage.has(providerId)}
                nameErrors={nameErrors}
                visibleApiKeys={visibleApiKeys}
                newModelInputs={newModelInputs}
                onApiKeyChange={onApiKeyChange}
                onNameChange={onNameChange}
                onAddModel={onAddModel}
                onRemoveModel={onRemoveModel}
                onSave={onSave}
                onDelete={onDelete}
                onCancel={onCancel}
                onToggleApiKeyVisibility={onToggleApiKeyVisibility}
                onAzureDeploymentAdd={onAzureDeploymentAdd}
                onAzureDeploymentRemove={onAzureDeploymentRemove}
                onAzureApiVersionChange={onAzureApiVersionChange}
                onNewModelInputChange={onNewModelInputChange}
                getButtonProps={getButtonProps}
                isLastItem={index === sortedProviders.length - 1}
              />
            );
          })
        )}

        {/* Add Provider button and dropdown */}
        <div className="provider-selector-container relative pt-4">
          <Button
            variant="secondary"
            onClick={onProviderSelectorToggle}
            className={`flex w-full items-center justify-center font-medium ${
              isDarkMode
                ? "border-blue-700 bg-blue-600 text-white hover:bg-blue-500"
                : "border-blue-200 bg-blue-100 text-blue-800 hover:bg-blue-200"
            }`}
          >
            <span className="mr-2 text-sm">+</span>{" "}
            <span className="text-sm">{t("options_models_addNewProvider")}</span>
          </Button>

          {isProviderSelectorOpen && (
            <div
              className={`absolute z-10 mt-2 w-full overflow-hidden rounded-md border ${
                isDarkMode
                  ? "border-blue-600 bg-slate-700 shadow-lg shadow-slate-900/50"
                  : "border-blue-200 bg-white shadow-xl shadow-blue-100/50"
              }`}
            >
              <div className="py-1">
                {/* Map through provider types to create buttons */}
                {Object.values(ProviderTypeEnum)
                  // Allow Azure to appear multiple times, but filter out other already added providers
                  .filter(
                    (type) =>
                      type === ProviderTypeEnum.AzureOpenAI || // Always show Azure
                      (type !== ProviderTypeEnum.CustomOpenAI &&
                        !providersFromStorage.has(type) &&
                        !modifiedProviders.has(type)),
                  )
                  .map((type) => (
                    <Button
                      key={type}
                      variant="ghost"
                      type="button"
                      className="w-full justify-start px-4 py-3 text-sm"
                      onClick={() => onProviderSelection(type)}
                    >
                      <span className="font-medium">
                        {getDefaultDisplayNameFromProviderId(type)}
                      </span>
                    </Button>
                  ))}

                {/* Custom provider button (always shown) */}
                <Button
                  variant="ghost"
                  type="button"
                  className="w-full justify-start px-4 py-3 text-sm"
                  onClick={() => onProviderSelection(ProviderTypeEnum.CustomOpenAI)}
                >
                  <span className="font-medium">
                    {t("options_models_providers_openaiCompatible")}
                  </span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
