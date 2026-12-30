import { ACCOUNTS, RESORTS, ROUTES } from "./config.js";
import { store } from "./data.js";
import { $, esc, link, missing } from "./dom.js";
import { t } from "./i18n.js";
import { drawMap } from "./map.js";
import { roadReport, routeMiles } from "./roads.js";
import { state } from "./state.js";
import { LEVEL_NAMES } from "./stations.js";

// ---------- roads

export const pill = (level) =>
  `<span class="pill l${level ?? "none"}">${t(level === null ? "no data" : LEVEL_NAMES[level])}</span>`;
const stationText = (s) =>
  s.level === null
    ? esc(t("Unknown code {code}", { code: s.status }))
    : pill(s.level);

function strip(report, way, label) {
  const total = routeMiles(report.route.id);
  // Drivers meet the stations in the order they travel, so each level runs on from its station that way.
  const stations = report.stations.filter(report.onWay(way));
  const at = (mile) => (mile / total) * 100;
  const bars = stations.map((s, i) => {
    const [from, to] =
      way === "up"
        ? [s.mile, stations[i + 1]?.mile ?? total]
        : [stations[i - 1]?.mile ?? 0, s.mile];
    return `<i class="l${s.level ?? "none"}" style="left:${at(from)}%;width:${at(to - from)}%" title="${esc(`${s.name}: ${s.status}`)}"></i>`;
  });
  const shut = report.closures
    .filter((c) => c.full && report.onWay(way)(c))
    .map(
      (c) =>
        `<em style="left:${at(c.mile)}%" title="${esc(`${t("Full closure")}: ${c.name}`)}">×</em>`
    );
  return `<div class="strip"><b>${t(label)}</b>${pill(report[way])}<div>${bars.join("")}${shut.join("")}</div></div>`;
}

export function renderRoads() {
  $("routes").innerHTML = ROUTES.map((route) => {
    const { up } = roadReport(route.id);
    return `<button data-route="${route.id}" aria-pressed="${route.id === state.route}">${pill(up)}<b>${RESORTS.find((r) => r.id === route.resort).name}</b> ${route.name}</button>`;
  }).join("");
  const report = roadReport(state.route);
  const { route } = report;
  const resort = RESORTS.find((r) => r.id === route.resort).name;
  $("strips").innerHTML = store.chains?.data
    ? `${strip(report, "up", "Going up")}${strip(report, "down", "Coming home")}<p class="ends"><span>${route.from}</span><span>${Math.round(routeMiles(route.id))} mi</span><span>${resort}</span></p><p class="note">${t("Each level is drawn from its station to the next one, so stretches are approximate.")}</p>
      <details><summary>${t("Chain stations")} (${report.stations.length})</summary><ul class="list">${report.stations.map((s) => `<li>${stationText(s)} <span>${esc(s.route)} ${esc(s.name)} · ${t(s.way === "down" ? "Coming home" : "Going up")} · ${t("mile {n}", { n: Math.round(s.mile) })} · ${esc(t("since {time}", { time: s.since }))}</span></li>`).join("")}</ul></details>`
    : missing("chains");
  $("closures").innerHTML = !store.closures?.data
    ? missing("closures")
    : report.closures.length === 0
      ? `<p class="note">${t("None reported on this route.")}</p>`
      : `<ul class="list">${report.closures
          .toSorted((a, b) => b.full - a.full)
          .map(
            (c) =>
              `<li>${c.full ? pill(5) : ""}<span><b>${esc(t(c.type === "Full" ? "Full closure" : c.type))}</b> · ${esc(c.route)} ${esc(c.name)} · ${esc(c.work)}${c.full ? "" : ` · ${esc(c.facility)}`} · ${t(c.way === "down" ? "Coming home" : "Going up")} · ${t("mile {n}", { n: Math.round(c.mile) })}${c.delay ? ` · ${t("{n} min delay", { n: c.delay })}` : ""}</span></li>`
          )
          .join("")}</ul>`;
  $("signs").innerHTML = !store.signs?.data
    ? missing("signs")
    : report.signs.length === 0
      ? `<p class="note">${t("All signs on this route are blank.")}</p>`
      : report.signs
          .map(
            (s) =>
              `<figure class="sign">${s.text.map((text) => `<pre>${esc(text)}</pre>`).join("")}<figcaption>${esc(s.route)} ${esc(s.name)}</figcaption></figure>`
          )
          .join("");
  $("cameras").innerHTML = !store.cameras?.data
    ? missing("cameras")
    : report.cameras.length === 0
      ? `<p class="note">${t("No cameras on this route.")}</p>`
      : report.cameras
          .map(
            (c, i) =>
              `<button data-camera="${i}"><img src="${esc(c.image)}" alt="" loading="lazy"><span>${esc(c.name)}</span><small>${esc(c.route)} · ${t("mile {n}", { n: Math.round(c.mile) })}</small></button>`
          )
          .join("");
  $("accounts").innerHTML = ACCOUNTS.filter(
    (a) => !a.resort || a.resort === route.resort
  )
    .map(
      (a) =>
        `<li><b>${a.name}</b> ${link(`https://x.com/${a.x}`, `@${a.x}`)}<small>${a.about}</small></li>`
    )
    .join("");
  drawMap(report, resort);
}

export function openCamera(index) {
  const camera = roadReport(state.route).cameras[index];
  const frames = [camera.image, ...camera.past];
  const slider = $("when");
  const show = () => {
    const back = frames.length - 1 - Number(slider.value);
    $("shot").src = frames[back];
    $("ago").textContent =
      back === 0 ? t("now") : t("{n} min ago", { n: back * camera.every });
  };
  $("shotName").textContent = `${camera.route} · ${camera.name}`;
  slider.max = String(frames.length - 1);
  slider.value = slider.max;
  slider.parentElement.hidden = frames.length === 1;
  // Assigned, so opening another camera replaces the last handler.
  // oxlint-disable-next-line unicorn/prefer-add-event-listener -- see above
  slider.oninput = show;
  show();
  $("viewer").showModal();
}
