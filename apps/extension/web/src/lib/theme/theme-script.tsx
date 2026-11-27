type Theme = "dark" | "light";

export const DEFAULT_THEME: Theme = "light";

declare global {
  interface Window {
    __theme: Theme;
    __onThemeChange: (theme: Theme) => void;
    __setPreferredTheme: (theme: Theme) => void;
  }
}

const code = () => {
  const localStorageKey = "__PREFERRED_THEME__";
  window.__onThemeChange = () => {};

  function setTheme(newTheme: Theme) {
    document.documentElement.classList.remove(window.__theme);
    window.__theme = newTheme;
    document.documentElement.dataset.theme = newTheme;
    window.__onThemeChange(newTheme);
    document.documentElement.classList.add(newTheme);
  }

  window.__setPreferredTheme = (newTheme: Theme) => {
    setTheme(newTheme);
    try {
      localStorage.setItem(localStorageKey, newTheme);
    } catch (err) {
      console.error(err);
    }
  };

  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");

  darkQuery.addEventListener("change", (e) => {
    window.__setPreferredTheme(e.matches ? "dark" : "light");
  });

  // Modify this line to force use light theme without considering system preference
  setTheme(DEFAULT_THEME);
};

const getTheme = `(${code})();`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: getTheme }} />;
}
