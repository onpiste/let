import { X } from "lucide-react";
import type { TabReference } from "../types/tab";

interface TabPillProps {
  tab: TabReference;
  onRemove: (tabId: number) => void;
  isDarkMode?: boolean;
}

export default function TabPill({ tab, onRemove, isDarkMode = false }: TabPillProps) {
  return (
    <div
      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs ${
        isDarkMode ? "bg-slate-700 text-gray-200" : "bg-gray-200 text-gray-700"
      }`}
    >
      {/* Favicon */}
      {tab.favIconUrl ? (
        <img
          src={tab.favIconUrl}
          alt=""
          className="h-3 w-3"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <div className={`h-3 w-3 rounded ${isDarkMode ? "bg-slate-600" : "bg-gray-400"}`} />
      )}

      {/* Tab title */}
      <span className="truncate max-w-[100px]">{tab.title}</span>

      {/* Remove button */}
      <button
        type="button"
        onClick={() => onRemove(tab.id)}
        className="ml-1 p-0.5 rounded hover:bg-gray-500 hover:bg-opacity-20"
        aria-label="Remove tab"
      >
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}
