import { t } from "@onpiste/i18n";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@workspace/ui/components/accordion";
import { BookText, FileText } from "lucide-react";
import { LogseqSettings } from "./LogseqSettings";
import { NotionSettings } from "./NotionSettings";

interface IntegrationsSettingsProps {
  isDarkMode?: boolean;
}

export const IntegrationsSettings = ({ isDarkMode = false }: IntegrationsSettingsProps) => {
  const integrations = [
    {
      id: "notion" as const,
      name: "Notion",
      icon: FileText,
      description: t("integrations_notion_description"),
    },
    {
      id: "logseq" as const,
      name: "Logseq",
      icon: BookText,
      description: "Save chat history to Logseq via local HTTP API",
    },
    // Future integrations can be added here
    // { id: "slack", name: "Slack", icon: SiSlack, description: "..." },
    // { id: "google-drive", name: "Google Drive", icon: SiGoogledrive, description: "..." },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className={`text-2xl font-bold ${isDarkMode ? "text-white" : "text-gray-900"}`}>
          {t("integrations_header")}
        </h2>
        <p className={`mt-2 ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
          {t("integrations_description")}
        </p>
      </div>

      {/* Integration List */}
      <Accordion type="single" collapsible defaultValue="notion" className="grid gap-4">
        {integrations.map((integration) => {
          const Icon = integration.icon;

          return (
            <AccordionItem
              key={integration.id}
              value={integration.id}
              className={`rounded-lg border transition-colors ${
                isDarkMode
                  ? "border-slate-700 bg-slate-800 data-[state=open]:border-blue-100"
                  : "border-gray-200 bg-white data-[state=open]:border-blue-100"
              }`}
            >
              <AccordionTrigger
                className={`px-6 py-4 hover:no-underline ${
                  isDarkMode ? "text-white" : "text-gray-900"
                }`}
              >
                <div className="flex items-center gap-3 flex-1">
                  <Icon className="size-5 shrink-0" />
                  <h3 className="text-lg font-semibold">{integration.name}</h3>
                </div>
              </AccordionTrigger>

              <AccordionContent
                className={`px-6 pb-6 ${isDarkMode ? "text-gray-300" : "text-gray-700"}`}
              >
                {integration.id === "notion" && <NotionSettings isDarkMode={isDarkMode} compact />}
                {integration.id === "logseq" && <LogseqSettings isDarkMode={isDarkMode} compact />}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>

      {/* Future Integrations Placeholder */}
      <div
        className={`rounded-lg border-2 border-dashed p-6 text-center ${
          isDarkMode ? "border-slate-700" : "border-gray-300"
        }`}
      >
        <p className={`text-sm ${isDarkMode ? "text-gray-400" : "text-gray-600"}`}>
          {t("integrations_more_coming")}
        </p>
      </div>
    </div>
  );
};
