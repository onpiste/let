import { t } from "@onpiste/i18n";
import { Download, Globe, Loader2, X } from "lucide-react";
import type { TabReference } from "../types/tab";

interface ContextStatusBarProps {
  currentTab?: TabReference;
  isDarkMode?: boolean;
  showDownloadTranscript?: boolean;
  isDownloadingTranscript?: boolean;
  onDownloadTranscript?: () => void | Promise<void>;
  onRemove?: () => void;
}

export default function ContextStatusBar({
  currentTab,
  isDarkMode = false,
  showDownloadTranscript = false,
  isDownloadingTranscript = false,
  onDownloadTranscript,
  onRemove,
}: ContextStatusBarProps) {
  if (!currentTab) {
    return null;
  }

  return (
    <div
      className={`flex items-center gap-2 px-3 py-2 text-sm border border-b-0 rounded-t-lg rounded-b-none  ${
        isDarkMode
          ? "bg-slate-800 border-slate-700 text-gray-300"
          : "bg-white border-gray-200 text-gray-600"
      }`}
    >
      {/* Favicon */}
      {currentTab.favIconUrl ? (
        <img
          src={currentTab.favIconUrl}
          alt=""
          className="h-4 w-4"
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <Globe className="size-4" />
      )}

      {/* Tab info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1">
          <span className="text-xs opacity-75 min-w-[72px]">{`${t("chat_context_currentTab")}: `}</span>
          <span className="truncate">{currentTab.title}</span>
        </div>
      </div>

      {showDownloadTranscript && onDownloadTranscript && (
        <button
          type="button"
          onClick={onDownloadTranscript}
          disabled={isDownloadingTranscript}
          className={`p-1 rounded transition-colors disabled:cursor-not-allowed ${
            isDarkMode
              ? "hover:bg-slate-700 text-gray-400 hover:text-gray-200 disabled:text-gray-500"
              : "hover:bg-gray-100 text-gray-400 hover:text-gray-600 disabled:text-gray-300"
          }`}
          aria-label="Download transcript"
          title="Download transcript"
        >
          {isDownloadingTranscript ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
        </button>
      )}

      {/* Remove button */}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className={`p-1 rounded transition-colors ${
            isDarkMode
              ? "hover:bg-slate-700 text-gray-400 hover:text-gray-200"
              : "hover:bg-gray-100 text-gray-400 hover:text-gray-600"
          }`}
          aria-label="Remove context"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
