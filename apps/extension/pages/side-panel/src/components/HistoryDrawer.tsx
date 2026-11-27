import { t } from "@onpiste/i18n";
import type { TaskMetrics } from "@onpiste/storage";
import { Activity, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { formatMetricsTooltip } from "./TaskMetricsDisplay";

interface ChatSessionSummary {
  id: string;
  title: string;
  createdAt: number;
  url?: string;
  taskMetrics?: TaskMetrics;
}

interface HistoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  sessions: ChatSessionSummary[];
  onSessionSelect: (sessionId: string) => void;
  onSessionDelete: (sessionId: string) => void;
  onCleanAllSessions: () => void;
  isDarkMode?: boolean;
}

const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  isOpen,
  onClose,
  sessions,
  onSessionSelect,
  onSessionDelete,
  onCleanAllSessions,
  isDarkMode = false,
}) => {
  const [searchQuery, setSearchQuery] = useState("");

  const _formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0 || diffDays === 1) {
      return "Today";
    }
    if (diffDays === 2) {
      return "Yesterday";
    }
    if (diffDays <= 30) {
      return `${diffDays} days ago`;
    }
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  };

  // Filter sessions based on search query
  const filteredSessions = sessions.filter((session) =>
    session.title.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  // Group sessions by time period
  const groupedSessions: { [key: string]: ChatSessionSummary[] } = {};
  const now = new Date();

  for (const session of filteredSessions) {
    const sessionDate = new Date(session.createdAt);
    const diffTime = Math.abs(now.getTime() - sessionDate.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    let group = "Older";
    if (diffDays <= 1) {
      group = "Today";
    } else if (diffDays <= 7) {
      group = "Last 7 Days";
    } else if (diffDays <= 30) {
      group = "Last Month";
    }

    if (!groupedSessions[group]) {
      groupedSessions[group] = [];
    }
    groupedSessions[group].push(session);
  }

  const groupOrder = ["Today", "Last 7 Days", "Last Month", "Older"];

  // Extract domain from URL
  const getDomainFromUrl = (url?: string): string | undefined => {
    if (!url) {
      return undefined;
    }
    try {
      const urlObj = new URL(url);
      return urlObj.hostname;
    } catch {
      // If URL parsing fails, try to extract domain manually
      const match = url.match(/^(?:https?:\/\/)?(?:www\.)?([^/]+)/);
      return match ? match[1] : url;
    }
  };

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50  z-40 transition-opacity duration-300"
          onClick={onClose}
        />
      )}

      {/* Drawer */}
      <div
        className={`fixed top-0 left-0 h-full w-80 z-50 flex flex-col transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } ${isDarkMode ? "bg-slate-900 border-r border-sky-800" : "bg-white border-r border-gray-200"}`}
      >
        {/* Search Bar */}
        <div className={`p-4 border-b ${isDarkMode ? "border-sky-800" : "border-gray-200"}`}>
          <div className="relative">
            <Search
              className={`absolute left-3 top-1/2 -translate-y-1/2 ${
                isDarkMode ? "text-gray-400" : "text-gray-500"
              }`}
              size={18}
            />
            <input
              type="text"
              placeholder="Search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full pl-10 pr-4 py-2 rounded-lg border ${
                isDarkMode
                  ? "bg-slate-800 border-sky-800 text-gray-200 placeholder-gray-500 focus:border-sky-600"
                  : "bg-gray-50 border-gray-300 text-gray-900 placeholder-gray-400 focus:border-blue-500"
              } focus:outline-none focus:ring-2 ${
                isDarkMode ? "focus:ring-sky-600/30" : "focus:ring-blue-500/30"
              }`}
            />
          </div>
        </div>

        {/* History List */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {/* Clean All Button */}
          {sessions.length > 0 && (
            <button
              onClick={onCleanAllSessions}
              className={`w-full flex items-center justify-center gap-2 mb-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isDarkMode
                  ? "bg-red-600/20 text-red-400 hover:bg-red-600/30"
                  : "bg-red-50 text-red-600 hover:bg-red-100"
              }`}
              type="button"
            >
              <Trash2 size={16} />
              {t("chat_history_cleanAll")}
            </button>
          )}

          {filteredSessions.length === 0 ? (
            <div
              className={`rounded-lg p-4 text-center text-sm ${
                isDarkMode ? "bg-slate-800 text-gray-400" : "bg-gray-50 text-gray-500"
              }`}
            >
              {searchQuery ? "No matching history" : t("chat_history_empty")}
            </div>
          ) : (
            <div className="space-y-4">
              {groupOrder.map(
                (groupName) =>
                  groupedSessions[groupName] &&
                  groupedSessions[groupName].length > 0 && (
                    <div key={groupName}>
                      <h3
                        className={`text-xs  mb-2 ${
                          isDarkMode ? "text-gray-500" : "text-gray-400"
                        }`}
                      >
                        {groupName}
                      </h3>
                      <div className="space-y-1">
                        {groupedSessions[groupName].map((session) => (
                          <div
                            key={session.id}
                            className={`group relative rounded-lg transition-all ${
                              isDarkMode ? "hover:bg-slate-800" : "hover:bg-gray-50"
                            }`}
                          >
                            <button
                              onClick={() => {
                                onSessionSelect(session.id);
                                onClose();
                              }}
                              className="w-full text-left px-3 py-2.5"
                              type="button"
                            >
                              <h4
                                className={`text-sm font-medium truncate ${
                                  isDarkMode ? "text-gray-200" : "text-gray-900"
                                }`}
                              >
                                {session.title}
                              </h4>
                              {session.url && (
                                <p
                                  className={`mt-0.5 text-xs truncate ${
                                    isDarkMode ? "text-sky-400" : "text-blue-600"
                                  }`}
                                >
                                  {getDomainFromUrl(session.url)}
                                </p>
                              )}
                            </button>
                            {/* Action buttons - show on hover */}
                            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              {session.taskMetrics &&
                                (session.taskMetrics.totalTokens > 0 ||
                                  session.taskMetrics.promptTokens > 0 ||
                                  session.taskMetrics.completionTokens > 0) && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                    }}
                                    className={`p-1.5 rounded transition-colors ${
                                      isDarkMode
                                        ? "bg-slate-700 text-green-400 hover:bg-slate-600"
                                        : "bg-white text-green-600 hover:bg-gray-100"
                                    }`}
                                    aria-label={formatMetricsTooltip(session.taskMetrics)}
                                    title={formatMetricsTooltip(session.taskMetrics)}
                                    type="button"
                                  >
                                    <Activity size={12} />
                                  </button>
                                )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSessionDelete(session.id);
                                }}
                                className={`p-1.5 rounded transition-colors ${
                                  isDarkMode
                                    ? "bg-slate-700 text-gray-400 hover:bg-slate-600"
                                    : "bg-white text-gray-500 hover:bg-gray-100"
                                }`}
                                aria-label={t("chat_history_delete")}
                                type="button"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ),
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default HistoryDrawer;
