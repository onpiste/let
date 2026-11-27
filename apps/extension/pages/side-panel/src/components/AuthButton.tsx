import { useMcpHost } from "@onpiste/shared/lib/hooks/useMcpHost";
import { formatNumber } from "@onpiste/shared/lib/utils/formatters";
import { getTokenLimitForPlan, PLAN_TYPES } from "@onpiste/shared/lib/utils/planConfig";
import { APP_ROUTES } from "@onpiste/storage";
import {
  ExternalLink,
  Loader2,
  LogOut,
  MessageSquare,
  Network,
  Settings,
  Shield,
  User,
} from "lucide-react";
import { type MouseEvent, useState } from "react";
import { useAuth } from "../hooks/useAuth";

interface AuthButtonProps {
  isDarkMode?: boolean;
  onFeedbackClick?: () => void;
  showMcpIcon?: boolean;
}
// const logger = createLogger("AuthButton");

export default function AuthButton({
  isDarkMode = false,

  onFeedbackClick,
  showMcpIcon = true,
}: AuthButtonProps) {
  const { isAuthenticated, user, isLoading, login, logout } = useAuth();
  const [showDropdown, setShowDropdown] = useState(false);
  const { status, loading: mcpLoading, startMcpHost, stopMcpHost } = useMcpHost();
  const triggerClassName = isDarkMode
    ? "text-slate-100 hover:bg-sky-900"
    : "text-slate-800 hover:bg-sky-100";
  const dropdownStyle = {
    backgroundColor: isDarkMode ? "#082f49" : "#ffffff",
    borderColor: isDarkMode ? "#7dd3fc" : "#cbd5e1",
    color: isDarkMode ? "#f8fafc" : "#0f172a",
  } as const;
  const dropdownHeaderStyle = {
    borderColor: isDarkMode ? "#bae6fd" : "#e2e8f0",
  } as const;
  const dropdownSecondaryTextStyle = {
    color: isDarkMode ? "#cbd5e1" : "#475569",
  } as const;
  const dropdownDividerStyle = {
    borderColor: isDarkMode ? "#0ea5e9" : "#e2e8f0",
  } as const;

  const getDropdownItemStyle = (destructive = false) =>
    ({
      color: destructive
        ? isDarkMode
          ? "#f87171"
          : "#dc2626"
        : isDarkMode
          ? "#f8fafc"
          : "#0f172a",
    }) as const;

  const handleItemMouseEnter = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.style.backgroundColor = isDarkMode ? "#075985" : "#f8fafc";
  };

  const handleItemMouseLeave = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.style.backgroundColor = "transparent";
  };

  const handleLogoutMouseEnter = (event: MouseEvent<HTMLButtonElement>) => {
    event.currentTarget.style.backgroundColor = isDarkMode ? "#075985" : "#fef2f2";
  };

  const handleLogin = async () => {
    await login();
  };

  const handleLogout = async () => {
    await logout();
    setShowDropdown(false);
  };

  const openDashboard = () => {
    chrome.tabs.create({ url: APP_ROUTES.DASHBOARD });
    setShowDropdown(false);
  };

  const handleMcpToggle = async () => {
    if (mcpLoading) {
      return;
    }
    if (status.isConnected) {
      await stopMcpHost();
    } else {
      await startMcpHost({ runMode: "stdio" });
    }
  };

  const handleMenuItemClick = (action?: () => void) => {
    if (action) {
      action();
    }
    setShowDropdown(false);
  };

  // Render based on auth state
  return (
    <>
      {isLoading ? (
        <div
          className={`flex items-center justify-center w-10 h-10 rounded-full ${
            isDarkMode ? "bg-sky-900" : "bg-sky-100"
          }`}
        >
          <Loader2 className={`w-5 h-5 animate-spin`} />
        </div>
      ) : !isAuthenticated ? (
        <div className="flex items-center gap-2">
          <button
            onClick={handleLogin}
            className={`flex items-center gap-2 rounded-lg transition-colors ${triggerClassName}`}
            title="Login to Onpiste"
          >
            <span className="text-sm font-medium">Login</span>
          </button>

          {/* Menu button for unauthenticated users */}
          <div className="relative">
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className={`p-3 rounded-lg transition-colors ${triggerClassName}`}
              title="Menu"
              aria-label="Open menu"
            >
              <Shield size={20} />
            </button>

            {showDropdown && (
              <>
                {/* Backdrop */}
                <div className="fixed inset-0 z-10" onClick={() => setShowDropdown(false)} />

                {/* Dropdown menu */}
                <div
                  className="absolute right-0 mt-2 z-20 w-56 rounded-lg border shadow-lg"
                  style={dropdownStyle}
                >
                  <div className="py-1">
                    {/* MCP Toggle */}
                    {showMcpIcon && (
                      <div className="flex w-full items-center justify-between px-4 py-2 text-sm">
                        <div className="flex items-center gap-2">
                          <Network
                            className={`w-4 h-4 ${
                              status.isConnected
                                ? "text-green-500"
                                : isDarkMode
                                  ? "text-sky-400"
                                  : "text-sky-600"
                            }`}
                          />
                          <span>MCP</span>
                        </div>
                        <button
                          onClick={handleMcpToggle}
                          disabled={mcpLoading}
                          className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                            mcpLoading
                              ? "cursor-not-allowed opacity-50"
                              : status.isConnected
                                ? "bg-green-500"
                                : isDarkMode
                                  ? "bg-sky-800"
                                  : "bg-gray-300"
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              status.isConnected ? "translate-x-5" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    {/* Settings */}
                    {
                      <button
                        onClick={() => chrome.runtime.openOptionsPage()}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors"
                        style={getDropdownItemStyle()}
                        onMouseEnter={handleItemMouseEnter}
                        onMouseLeave={handleItemMouseLeave}
                      >
                        <Settings className="w-4 h-4" />
                        Settings
                      </button>
                    }

                    {/* Feedback */}
                    {onFeedbackClick && (
                      <button
                        onClick={() => handleMenuItemClick(onFeedbackClick)}
                        className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors"
                        style={getDropdownItemStyle()}
                        onMouseEnter={handleItemMouseEnter}
                        onMouseLeave={handleItemMouseLeave}
                      >
                        <MessageSquare className="w-4 h-4" />
                        Feedback
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="relative">
          <button
            onClick={() => setShowDropdown(!showDropdown)}
            className={`flex items-center gap-2 px-2 py-2 rounded-lg transition-colors ${triggerClassName}`}
            title={user?.name || user?.email || "User"}
          >
            {user?.image ? (
              <img
                src={user.image}
                alt={user.name || "User"}
                className="w-8 h-8 rounded-full object-cover"
              />
            ) : (
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-full ${
                  isDarkMode ? "bg-sky-900" : "bg-sky-200"
                }`}
              >
                <User className={`w-4 h-4`} />
              </div>
            )}
            <div className="text-left max-w-[120px] hidden sm:block">
              <div className={`text-sm font-medium truncate`}>{user?.name || "User"}</div>
              <div className={`text-xs truncate`}>{user?.planType || PLAN_TYPES.FREE}</div>
            </div>
          </button>

          {showDropdown && (
            <>
              {/* Backdrop */}
              <div className="fixed inset-0 z-10" onClick={() => setShowDropdown(false)} />

              {/* Dropdown menu */}
              <div
                className="absolute right-0 mt-2 z-20 w-56 rounded-lg border shadow-lg"
                style={dropdownStyle}
              >
                <div className="border-b px-4 py-3" style={dropdownHeaderStyle}>
                  <div className={`text-base font-medium`}>{user?.name || "User"}</div>
                  <div className="text-xs" style={dropdownSecondaryTextStyle}>
                    {user?.email}
                  </div>
                  <div className="mt-1 text-xs" style={dropdownSecondaryTextStyle}>
                    {user?.planType} Plan • {formatNumber(user?.usedCredits || 0)}/
                    {formatNumber(getTokenLimitForPlan(user?.planType))} credits
                  </div>
                </div>

                <div className="py-1">
                  {/* MCP Toggle */}
                  {showMcpIcon && (
                    <div className="flex w-full items-center justify-between px-4 py-2 text-sm">
                      <div className="flex items-center gap-2">
                        <Network
                          className={`w-4 h-4 ${
                            status.isConnected
                              ? "text-green-500"
                              : isDarkMode
                                ? "text-sky-400"
                                : "text-sky-600"
                          }`}
                        />
                        <span>MCP</span>
                      </div>
                      <button
                        onClick={handleMcpToggle}
                        disabled={mcpLoading}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          mcpLoading
                            ? "cursor-not-allowed opacity-50"
                            : status.isConnected
                              ? "bg-green-500"
                              : isDarkMode
                                ? "bg-sky-800"
                                : "bg-gray-300"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            status.isConnected ? "translate-x-5" : "translate-x-0.5"
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  {/* Settings */}
                  {
                    <button
                      onClick={() => chrome.runtime.openOptionsPage()}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors"
                      style={getDropdownItemStyle()}
                      onMouseEnter={handleItemMouseEnter}
                      onMouseLeave={handleItemMouseLeave}
                    >
                      <Settings className="w-4 h-4" />
                      Settings
                    </button>
                  }

                  {/* Feedback */}
                  {onFeedbackClick && (
                    <button
                      onClick={() => handleMenuItemClick(onFeedbackClick)}
                      className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors"
                      style={getDropdownItemStyle()}
                      onMouseEnter={handleItemMouseEnter}
                      onMouseLeave={handleItemMouseLeave}
                    >
                      <MessageSquare className="w-4 h-4" />
                      Feedback
                    </button>
                  )}

                  {/* Divider before Dashboard/Logout */}
                  <div className="my-1 border-t" style={dropdownDividerStyle} />

                  <button
                    onClick={openDashboard}
                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors"
                    style={getDropdownItemStyle()}
                    onMouseEnter={handleItemMouseEnter}
                    onMouseLeave={handleItemMouseLeave}
                  >
                    <ExternalLink className="w-4 h-4" />
                    View Dashboard
                  </button>

                  <button
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm transition-colors"
                    style={getDropdownItemStyle(true)}
                    onMouseEnter={handleLogoutMouseEnter}
                    onMouseLeave={handleItemMouseLeave}
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </>
  );
}
