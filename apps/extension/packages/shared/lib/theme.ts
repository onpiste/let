/**
 * Light or dark mode for the extension's pages, as Runlet's web app picks it
 * (apps/web/index.html): the mode saved by the chat's theme button, else
 * the system's. The side panel and options page share one origin, so one
 * saved mode applies to both. An extension page can't run an inline
 * script, so each page calls this before it renders.
 */
export function applyTheme() {
  let mode: string | null = null;
  try {
    mode = localStorage.getItem("theme");
  } catch {
    // Storage blocked: follow the system.
  }
  const dark =
    mode === "dark" ||
    (mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  const root = document.documentElement;
  // The chat's styles read data-mode; the options page's Tailwind, `.dark`.
  root.setAttribute("data-mode", dark ? "dark" : "light");
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
}
