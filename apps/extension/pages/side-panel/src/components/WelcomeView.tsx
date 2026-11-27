import { t } from "@onpiste/i18n";

type Props = {
  isDarkMode: boolean;
  onLogin: () => Promise<void> | void;
};

export default function WelcomeView({ isDarkMode, onLogin }: Props) {
  return (
    <div className={`flex flex-1 items-center justify-center p-8`}>
      <div className="max-w-md text-center">
        <img src="/icon-128.png" alt="Onpiste Logo" className="mx-auto mb-4 size-12" />
        <h3 className={`mb-2 text-lg font-semibold`}>{t("welcome_title")}</h3>
        <button
          onClick={onLogin}
          className={`my-4 rounded-lg px-4 py-2 font-medium transition-colors ${
            isDarkMode
              ? "bg-sky-600 text-white hover:bg-sky-700"
              : "bg-sky-500 text-white hover:bg-sky-600"
          }`}
        >
          {t("welcome_loginButton")}
        </button>
      </div>
    </div>
  );
}
