import { cn } from "@workspace/ui/lib/utils";
import { Code, FileText } from "lucide-react";
import { useEffect, useRef } from "react";
import type { SuggestionItem } from "../types/tab";

interface TabSuggestionsProps {
  suggestions: SuggestionItem[];
  selectedIndex: number;
  onSelect: (item: SuggestionItem) => void;
  visible: boolean;
  isDarkMode?: boolean;
}

interface GroupedSuggestions {
  commands: SuggestionItem[];
  integrations: SuggestionItem[];
  tabs: SuggestionItem[];
}

export default function TabSuggestions({
  suggestions,
  selectedIndex,
  onSelect,
  visible,
  isDarkMode = false,
}: TabSuggestionsProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to selected item when index changes
  useEffect(() => {
    if (!visible || selectedIndex < 0 || !scrollContainerRef.current) {
      return;
    }

    const selectedElement = scrollContainerRef.current.querySelector(
      `[data-suggestion-index="${selectedIndex}"]`,
    ) as HTMLElement;

    if (selectedElement) {
      selectedElement.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [selectedIndex, visible]);

  if (!visible || suggestions.length === 0) {
    return null;
  }

  // Group suggestions by type
  const grouped: GroupedSuggestions = {
    commands: [],
    integrations: [],
    tabs: [],
  };

  suggestions.forEach((item) => {
    if (item.type === "command") {
      grouped.commands.push(item);
    } else if (item.type === "integration") {
      grouped.integrations.push(item);
    } else {
      grouped.tabs.push(item);
    }
  });

  // Calculate starting indices for each group
  const commandsStartIndex = 0;
  const integrationsStartIndex = grouped.commands.length;
  const tabsStartIndex = integrationsStartIndex + grouped.integrations.length;

  const renderItem = (item: SuggestionItem, index: number) => {
    const key =
      item.type === "integration"
        ? `integration-${item.id}`
        : item.type === "command"
          ? `command-${item.id}`
          : `tab-${item.id}`;

    return (
      <button
        key={key}
        type="button"
        data-suggestion-index={index}
        onClick={() => onSelect(item)}
        className={cn(
          "w-full flex items-center gap-2 px-3 py-2 text-left text-sm transition-colors",
          index === selectedIndex
            ? isDarkMode
              ? "bg-sky-600 text-white"
              : "bg-sky-100 text-sky-800"
            : isDarkMode
              ? "text-gray-200 hover:bg-slate-700"
              : "text-gray-700 hover:bg-gray-50",
        )}
      >
        {/* Icon - Integration emoji/icon, Command prefix, or Tab favicon */}
        {item.type === "integration" ? (
          item.emoji ? (
            <span className="h-4 w-4 flex-shrink-0 text-center">{item.emoji}</span>
          ) : (
            <FileText className="h-4 w-4 flex-shrink-0" />
          )
        ) : item.type === "command" ? (
          <Code className="h-4 w-4 flex-shrink-0" />
        ) : item.favIconUrl ? (
          <img
            src={item.favIconUrl}
            alt=""
            className="h-4 w-4 flex-shrink-0"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : (
          <div
            className={cn(
              "h-4 w-4 rounded flex-shrink-0",
              isDarkMode ? "bg-slate-600" : "bg-gray-300",
            )}
          />
        )}

        {/* Item info */}
        <div className="flex-1 min-w-0">
          <div className="truncate font-medium">
            {item.type === "command"
              ? item.command.startsWith("@")
                ? item.command.slice(1)
                : item.command
              : item.title}
          </div>
          <div
            className={cn(
              "text-xs truncate",
              index === selectedIndex
                ? isDarkMode
                  ? "text-sky-200"
                  : "text-sky-600"
                : isDarkMode
                  ? "text-gray-400"
                  : "text-gray-500",
            )}
          >
            {item.type === "integration"
              ? item.description
              : item.type === "command"
                ? item.description
                : item.url}
          </div>
        </div>
      </button>
    );
  };

  return (
    <div
      className={cn(
        "fixed bottom-40 left-4 right-4 z-[9999] rounded-lg border shadow-lg bg-white",
        isDarkMode ? "border-slate-600 text-slate-200" : "border-gray-200 text-gray-700",
      )}
    >
      <div ref={scrollContainerRef} className="max-h-80 overflow-y-auto">
        {/* Commands group */}
        {grouped.commands.length > 0 && (
          <div>
            <div
              className={cn(
                "px-3 py-1.5  font-small tracking-wide",
                isDarkMode ? "text-gray-400" : "text-gray-500",
              )}
            >
              Snippets
            </div>
            {grouped.commands.map((item, localIndex) =>
              renderItem(item, commandsStartIndex + localIndex),
            )}
          </div>
        )}

        {/* Integrations group */}
        {grouped.integrations.length > 0 && (
          <div>
            <div
              className={cn(
                "px-3 py-1.5  font-small tracking-wide",
                isDarkMode ? "text-gray-400" : "text-gray-500",
              )}
            >
              Apps
            </div>
            {grouped.integrations.map((item, localIndex) =>
              renderItem(item, integrationsStartIndex + localIndex),
            )}
          </div>
        )}

        {/* Tabs group */}
        {grouped.tabs.length > 0 && (
          <div>
            <div
              className={cn(
                "px-3 py-1.5  font-small tracking-wide",
                isDarkMode ? "text-gray-400" : "text-gray-500",
              )}
            >
              Tabs
            </div>
            {grouped.tabs.map((item, localIndex) => renderItem(item, tabsStartIndex + localIndex))}
          </div>
        )}
      </div>
    </div>
  );
}
