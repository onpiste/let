import { t } from "@onpiste/i18n";
import { generalSettingsStore } from "@onpiste/storage";
import {
  type CustomCommand,
  CustomCommandService,
} from "@onpiste/storage/lib/services/customCommandService";
import { Plus, Zap } from "lucide-react";
import { useEffect, useState } from "react";

interface QuickStartProps {
  onCommandSelect: (command: string) => void;
  onAutoSummary?: () => void;
  isDarkMode?: boolean;
}

export default function QuickStart({
  onCommandSelect,
  onAutoSummary,
  isDarkMode: _isDarkMode,
}: QuickStartProps) {
  const [commands, setCommands] = useState<CustomCommand[]>([]);

  const buttonClassName =
    "flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm font-normal text-gray-800 transition-colors hover:bg-gray-50 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-gray-800";

  const loadCommands = async () => {
    try {
      const enabledCommands = await CustomCommandService.getEnabledCommands();
      setCommands(enabledCommands);
    } catch (error) {
      console.error("Failed to load custom commands:", error);
    }
  };

  useEffect(() => {
    loadCommands();

    // Subscribe to settings changes
    const unsubscribe = generalSettingsStore.subscribe(() => {
      loadCommands();
    });

    return unsubscribe;
  }, []);

  const handleCommandClick = (command: CustomCommand) => {
    onCommandSelect(command.command);
  };

  const handleAutoSummaryClick = () => {
    onAutoSummary?.();
  };

  const handleAddClick = async () => {
    const optionsUrl = chrome.runtime.getURL("options/index.html#snippets");

    // Try to find existing options page tab
    chrome.tabs.query({ url: chrome.runtime.getURL("options/index.html*") }, (tabs) => {
      if (tabs.length > 0 && tabs[0].id) {
        // Update existing tab with hash
        chrome.tabs.update(tabs[0].id, { url: optionsUrl, active: true });
      } else {
        // Create new tab with hash
        chrome.tabs.create({ url: optionsUrl });
      }
    });
  };

  return (
    <div className="absolute bottom-full right-3 mb-2 z-0 flex flex-col items-end gap-2">
      <button type="button" onClick={handleAutoSummaryClick} className={buttonClassName}>
        <Zap size={14} />
        <span> Summary</span>
      </button>

      {/* Custom command buttons */}
      {commands.map((command) => (
        <button
          key={command.id}
          type="button"
          onClick={() => handleCommandClick(command)}
          className={buttonClassName}
        >
          <Zap size={14} />
          <span className="truncate">{command.description || command.command}</span>
        </button>
      ))}

      {/* Add new snippet button */}
      <button type="button" onClick={handleAddClick} className={buttonClassName}>
        <Plus size={14} />
        <span>{t("options_customCommands_add")}</span>
      </button>
    </div>
  );
}
