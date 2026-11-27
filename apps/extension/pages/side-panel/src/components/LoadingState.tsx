import { t } from "@onpiste/i18n";

interface LoadingStateProps {
  isDarkMode: boolean;
}

const LoadingState = ({ isDarkMode }: LoadingStateProps) => {
  return (
    <div className={`flex flex-1 items-center justify-center p-8`}>
      <div className="text-center">
        <div className="mx-auto mb-4 size-8 animate-spin rounded-full border-2 border-sky-400 border-t-transparent" />
        <p>{t("status_checkingConfig")}</p>
      </div>
    </div>
  );
};

export default LoadingState;
