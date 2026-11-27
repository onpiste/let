import { t } from "@onpiste/i18n";
import { Menu, Plus } from "lucide-react";
import useDarkMode from "../hooks/useDarkMode";
import AuthButton from "./AuthButton";

type Props = {
  onToggleHistory: () => void | Promise<void>;
  onNewChat: () => void;

  onOpenFeedback: () => void;
  showMcpIcon: boolean;
};

export default function SidePanelHeader({
  onToggleHistory,
  onNewChat,

  onOpenFeedback,
  showMcpIcon,
}: Props) {
  const isDarkMode = useDarkMode();
  const headerButtonClassName = `p-2 rounded-lg transition-colors cursor-pointer ${
    isDarkMode ? "text-slate-100 hover:bg-sky-900" : "text-slate-800 hover:bg-sky-100"
  }`;

  return (
    <header className="header relative">
      <div className="header-logo">
        <button
          type="button"
          onClick={onToggleHistory}
          className={headerButtonClassName}
          aria-label="Toggle history"
          title="History"
        >
          <Menu size={20} />
        </button>
      </div>

      <div className="header-icons">
        <button
          type="button"
          onClick={onNewChat}
          onKeyDown={(e) => e.key === "Enter" && onNewChat()}
          className={`header-icon ${headerButtonClassName}`}
          aria-label={t("nav_newChat_a11y")}
          tabIndex={0}
        >
          <Plus size={20} />
        </button>

        {/* Auth Button with menu items */}
        <AuthButton
          isDarkMode={isDarkMode}
          onFeedbackClick={onOpenFeedback}
          showMcpIcon={showMcpIcon}
        />
      </div>
    </header>
  );
}
