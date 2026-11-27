import type { CustomCommand } from "@onpiste/storage/lib/services/customCommandService";

interface CommandSuggestionsProps {
  suggestions: CustomCommand[];
  selectedIndex: number;
  onSelect: (command: CustomCommand) => void;
  visible: boolean;
  isDarkMode?: boolean;
}

export default function CommandSuggestions({
  suggestions,
  selectedIndex,
  onSelect,
  visible,
  isDarkMode = false,
}: CommandSuggestionsProps) {
  if (!visible || suggestions.length === 0) {
    return null;
  }

  return (
    <div
      className={`fixed bottom-40 left-4 right-4 z-[9999] rounded-lg border shadow-lg ${
        isDarkMode ? "border-slate-600 bg-slate-800" : "border-gray-200 bg-white"
      }`}
    >
      <div className="max-h-48 overflow-y-auto">
        {suggestions.map((command, index) => (
          <button
            key={command.id}
            type="button"
            onClick={() => onSelect(command)}
            className={`w-full px-3 py-2 text-left text-sm transition-colors ${
              index === selectedIndex
                ? isDarkMode
                  ? "bg-sky-600 text-white"
                  : "bg-sky-100 text-sky-800"
                : isDarkMode
                  ? "text-gray-200 hover:bg-slate-700"
                  : "text-gray-700 hover:bg-gray-50"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">{command.command}</span>
              <span
                className={`text-xs ${index === selectedIndex ? "text-gray-400" : "text-gray-500"}`}
              >
                {command.description}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
