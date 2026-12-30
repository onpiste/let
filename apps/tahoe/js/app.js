import { card } from "./cards.js";
import { dayWeather, drawHours, nextDays, skyIcon } from "./charts.js";
import { PASSES, RESORTS } from "./config.js";
import { loadAll, store } from "./data.js";
import {
  $,
  esc,
  inches,
  missing,
  shortDate,
  stampName,
  timeName,
  weekday
} from "./dom.js";
import { lang, t } from "./i18n.js";
import { openCamera, pill, renderRoads } from "./road-view.js";
import { blockedPasses, save, state } from "./state.js";

// ---------- top

function renderTop() {
  document.documentElement.lang = lang.zh ? "zh-CN" : "en";
  document.title = t("Tahoe Ski Conditions");
  for (const node of document.querySelectorAll("[data-t]"))
    node.textContent = t(node.dataset.t);
  for (const button of document.querySelectorAll("[data-lang]"))
    button.setAttribute(
      "aria-pressed",
      (button.dataset.lang === "zh") === lang.zh
    );
  $("pass").innerHTML =
    `<option value="any">${esc(t("All passes"))}</option>${PASSES.map((p) => `<option value="${p.id}">${p.name}</option>`).join("")}`;
  $("pass").value = state.pass;

  const entries = Object.entries(store);
  const live = entries.filter(([, s]) => s.at && !s.saved).map(([, s]) => s.at);
  $("updated").textContent =
    live.length > 0
      ? t("Updated {time}", { time: timeName(Math.max(...live)) })
      : "";
  const old = entries.filter(([, s]) => s.saved).map(([, s]) => s.at);
  const stale = entries
    .filter(([, s]) => s.failed && s.data)
    .map(([name]) => t(name));
  $("banner").hidden = old.length === 0 && stale.length === 0;
  $("banner").textContent =
    old.length > 0
      ? t("Saved copy from {time}, not live. Check QuickMap before driving.", {
          time: stampName(Math.min(...old))
        })
      : t("Last refresh failed for: {names}. Showing older data.", {
          names: stale.join(", ")
        });

  $("days").innerHTML = nextDays(10)
    .map((key) => {
      const out = RESORTS.filter((r) => blockedPasses(r.id, key).length > 0);
      const note =
        out.length === RESORTS.length
          ? t("blackout")
          : out.map((r) => r.name[0]).join(" ");
      return `<button data-day="${key}" aria-pressed="${key === state.day}"><b>${weekday(key)}</b><span>${shortDate(key)}</span><i title="${esc(note && t("blackout"))}">${esc(note)}</i></button>`;
    })
    .join("");
}

// ---------- forecast

function renderForecast() {
  const all = store.weather?.data;
  if (!all) {
    $("grid").innerHTML = $("hours").innerHTML = missing("weather");
    return;
  }
  const days = nextDays(10).filter((key) =>
    RESORTS.some((r) => dayWeather(all[r.id].hours, key))
  );
  $("grid").innerHTML =
    `<table><thead><tr><td></td>${days.map((key) => `<th scope="col" class="${key === state.day ? "on" : ""}">${weekday(key)}<span>${shortDate(key)}</span></th>`).join("")}</tr></thead><tbody>${RESORTS.map(
      (r) =>
        `<tr><th scope="row" class="${r.id}">${r.name}</th>${days
          .map((key) => {
            const day = dayWeather(all[r.id].hours, key);
            return `<td class="${key === state.day ? "on" : ""}">${day ? `${skyIcon(day.sky)}<b>${inches(day.snow)} in</b><span class="${day.gust >= r.hold ? "bad" : ""}">${day.gust ? Math.round(day.gust) : "–"} mph</span><span>${Math.round(day.high)}° / ${Math.round(day.low)}°</span>` : "–"}</td>`;
          })
          .join("")}</tr>`
    ).join("")}</tbody></table>`;

  $("hours").innerHTML = RESORTS.map(
    (r) =>
      `<div class="hours"><h3 class="${r.id}">${r.name} <output></output></h3><div data-hours="${r.id}"></div></div>`
  ).join("");
  const end = Date.now() + 5 * 86400000;
  for (const r of RESORTS) {
    const hours = all[r.id].hours.filter((h) => h.t < end);
    if (hours.length > 0)
      drawHours(document.querySelector(`[data-hours="${r.id}"]`), r, hours, {
        dayName: weekday,
        timeName
      });
  }
}

// ---------- page

function render() {
  renderTop();
  $("cards").innerHTML = RESORTS.map(card).join("");
  renderForecast();
  $("legend").innerHTML = [
    "no controls",
    "chains or snow tires",
    "chains, except 4WD/AWD with snow tires",
    "chains on all vehicles",
    "traffic held at the checkpoint",
    "road closed"
  ]
    .map((text, level) => `<li>${pill(level)} ${t(text)}</li>`)
    .join("");
  renderRoads();
  const source = store.weather?.data?.kirkwood.source;
  $("notes").innerHTML = [
    t(
      "Measured snow is the change in depth at a USDA SNOTEL station near each resort, so settling lowers it: {stations}.",
      {
        stations: RESORTS.map(
          (r) =>
            `${r.name} – ${r.snotel.name}, ${r.snotel.ft.toLocaleString()} ft`
        ).join("; ")
      }
    ),
    source &&
      t(
        "Weather numbers here come from {source}. Weather Service text and alerts are in English.",
        { source }
      ),
    source === "NWS" &&
      t(
        "Today's totals from the Weather Service cover only the hours still in its forecast. A dash means no snow amount has been issued yet."
      )
  ]
    .filter(Boolean)
    .map((text) => `<p>${esc(text)}</p>`)
    .join("");
}

function set(change) {
  save(change);
  render();
}

let queued = 0;
const renderSoon = () => {
  cancelAnimationFrame(queued);
  queued = requestAnimationFrame(render);
};
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  const { day, route, camera, lang: language } = button.dataset;
  if (day) set({ day });
  if (route) set({ route });
  if (camera) openCamera(Number(camera));
  if (language) {
    lang.zh = language === "zh";
    set({});
  }
});
// Error events don't bubble, so listen on the way down.
document.addEventListener(
  "error",
  (event) => {
    if (event.target.tagName === "IMG" && !event.target.closest("#map"))
      event.target.classList.add("broken");
  },
  true
);
document.addEventListener(
  "load",
  (event) => {
    if (event.target.tagName === "IMG") event.target.classList.remove("broken");
  },
  true
);
$("pass").addEventListener("change", (event) =>
  set({ pass: event.target.value })
);
$("refresh").addEventListener("click", () => void loadAll(renderSoon, true));
$("closeViewer").addEventListener("click", () => $("viewer").close());
let lastWidth = innerWidth;
addEventListener("resize", () => {
  if (innerWidth !== lastWidth) renderSoon();
  lastWidth = innerWidth;
});

render();
void loadAll(renderSoon);
setInterval(() => {
  if (!document.hidden && !$("viewer").open) void loadAll(renderSoon);
}, 300000);
