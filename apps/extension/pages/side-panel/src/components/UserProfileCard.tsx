import { formatNumber } from "@onpiste/shared/lib/utils/formatters";
import { getTokenLimitForPlan, PLAN_TYPES } from "@onpiste/shared/lib/utils/planConfig";
import { APP_ROUTES, type UserProfile } from "@onpiste/storage";
import { ExternalLink } from "lucide-react";

interface UserProfileCardProps {
  user: UserProfile;
  isDarkMode?: boolean;
}

export default function UserProfileCard({ user, isDarkMode = false }: UserProfileCardProps) {
  const creditsLimit = getTokenLimitForPlan(user.planType);
  const creditsPercentage = creditsLimit > 0 ? (user.usedCredits / creditsLimit) * 100 : 0;

  const getPlanBadgeColor = (planType: string) => {
    switch (planType?.toUpperCase()) {
      case PLAN_TYPES.PRO:
        return isDarkMode ? "bg-purple-900 text-purple-200" : "bg-purple-100 text-purple-800";
      case PLAN_TYPES.MAX:
        return isDarkMode ? "bg-orange-900 text-orange-200" : "bg-orange-100 text-orange-800";
      default:
        return isDarkMode ? "bg-gray-700 text-gray-200" : "bg-gray-100 text-gray-800";
    }
  };

  const openDashboard = () => {
    chrome.tabs.create({ url: APP_ROUTES.DASHBOARD });
  };

  return (
    <div
      className={`rounded-lg p-4 space-y-4 ${
        isDarkMode ? "bg-sky-950 border border-sky-800" : "bg-white border border-sky-200"
      }`}
    >
      {/* User Info */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          {user.image ? (
            <img
              src={user.image}
              alt={user.name || "User"}
              className="w-12 h-12 rounded-full object-cover"
            />
          ) : (
            <div
              className={`flex items-center justify-center w-12 h-12 rounded-full text-lg  ${
                isDarkMode ? "bg-sky-900" : "bg-sky-200"
              }`}
            >
              {user.name?.charAt(0)?.toUpperCase() || "U"}
            </div>
          )}
          <div>
            <div className={`font-medium`}>{user.name || "User"}</div>
            <div className={`text-sm`}>{user.email}</div>
          </div>
        </div>

        <span className={`px-2 py-1 text-xs  rounded-full ${getPlanBadgeColor(user.planType)}`}>
          {user.planType || PLAN_TYPES.FREE}
        </span>
      </div>

      {/* Credits Usage */}
      <div>
        <div className="flex justify-between items-center mb-2">
          <span className={`text-sm font-medium`}>Credits</span>
          <span className={`text-sm`}>
            {formatNumber(user.usedCredits)} / {formatNumber(creditsLimit)}
          </span>
        </div>
        <div
          className={`w-full h-2 rounded-full overflow-hidden ${
            isDarkMode ? "bg-sky-900" : "bg-sky-100"
          }`}
        >
          <div
            className={`h-full transition-all ${
              creditsPercentage >= 90
                ? "bg-red-500"
                : creditsPercentage >= 70
                  ? "bg-yellow-500"
                  : "bg-green-500"
            }`}
            style={{ width: `${Math.min(creditsPercentage, 100)}%` }}
          />
        </div>
      </div>

      {/* Dashboard Link */}
      <button
        onClick={openDashboard}
        className={`flex items-center justify-center gap-2 w-full px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
          isDarkMode
            ? "bg-sky-900 hover:bg-sky-800 text-sky-100"
            : "bg-sky-600 hover:bg-sky-700 text-white"
        }`}
      >
        <ExternalLink className="w-4 h-4" />
        View Dashboard
      </button>
    </div>
  );
}
