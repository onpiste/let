import { nextDays } from "./charts.js";
import { HOLIDAYS, PASSES, ROUTES } from "./config.js";
import { dayKey } from "./dates.js";
import { lang } from "./i18n.js";

// ---------- state: the URL wins, then what this browser remembers

let saved = {};
try {
  saved = JSON.parse(localStorage.getItem("tahoe") ?? "{}") ?? {};
} catch {
  // Storage can be blocked; the page works without it.
}
const query = new URLSearchParams(location.search);
const choose = (name, allowed, fallback) =>
  [query.get(name), saved[name]].find((v) => allowed.includes(v)) ?? fallback;
export const state = {
  day: choose("day", nextDays(10), dayKey(Date.now())),
  route: choose(
    "route",
    ROUTES.map((r) => r.id),
    "kirkwood"
  ),
  pass: choose(
    "pass",
    PASSES.map((p) => p.id),
    "any"
  )
};
lang.zh =
  choose(
    "lang",
    ["zh", "en"],
    navigator.language.toLowerCase().startsWith("zh") ? "zh" : "en"
  ) === "zh";

export function save(change) {
  Object.assign(state, change);
  const next = new URLSearchParams({ day: state.day, route: state.route });
  if (state.pass !== "any") next.set("pass", state.pass);
  try {
    history.replaceState(null, "", `?${next}`);
    localStorage.setItem(
      "tahoe",
      JSON.stringify({
        route: state.route,
        pass: state.pass,
        lang: lang.zh ? "zh" : "en"
      })
    );
  } catch {
    // Same: only a convenience.
  }
}

const isSaturday = (key) => new Date(`${key}T12:00:00Z`).getUTCDay() === 6;
export const blockedPasses = (resortId, key) =>
  PASSES.filter((p) => state.pass === "any" || p.id === state.pass).filter(
    (p) =>
      (p.holidays && HOLIDAYS.includes(key)) ||
      (p.saturdays?.includes(resortId) && isSaturday(key))
  );
