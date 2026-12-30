import { dayWeather } from "./charts.js";
import { store } from "./data.js";
import { dayKey } from "./dates.js";
import {
  esc,
  inches,
  link,
  missing,
  signed,
  timeName,
  weekday
} from "./dom.js";
import { t } from "./i18n.js";
import { blockedPasses, state } from "./state.js";

// ---------- resort cards

export function card(r) {
  const wx = store.weather?.data?.[r.id];
  const day = wx && dayWeather(wx.hours, state.day);
  const snow = store.snotel?.data?.[r.id];
  const outlook = store.outlook?.data?.[r.id];
  const blocked = blockedPasses(r.id, state.day);
  const windy = day?.gust >= r.hold;
  const periods = (outlook?.periods ?? []).filter(
    (p) => dayKey(Date.parse(p.start)) === state.day
  );
  return `<article class="card ${r.id}">
    <h2>${r.name}</h2><p class="note">${t("summit {a} ft · base {b} ft", { a: r.summit.ft.toLocaleString(), b: r.base.ft.toLocaleString() })}</p>
    ${blocked.length > 0 ? `<p class="blocked">${esc(t("Blackout for {passes}", { passes: blocked.map((p) => p.name).join(", ") }))}</p>` : ""}
    <p class="ask">${esc(t("Is it open? This page can't read lift status."))} ${link(r.links.status, t("Check the resort"))}</p>
    <dl class="stats">
      <div><dt>${t("Measured snow, 24h")}</dt><dd>${snow ? signed(snow.day) : "–"}</dd><small>${snow ? t("72h {n} · depth {d}", { n: signed(snow.three), d: `${snow.depth} in` }) : ""}</small></div>
      <div><dt>${t("New snow, {day}", { day: weekday(state.day) })}</dt><dd>${day ? inches(day.snow) : "–"} in</dd><small>${day ? t("high {a}° / low {b}°", { a: Math.round(day.high), b: Math.round(day.low) }) : ""}</small></div>
      <div class="${windy ? "bad" : ""}"><dt>${t("Summit gust, 9am–4pm")}</dt><dd>${day?.gust ? Math.round(day.gust) : "–"} mph</dd><small>${day?.gust ? t(windy ? "often stops lifts" : "below the usual {n} mph hold", { n: r.hold }) : ""}</small></div>
    </dl>
    ${(outlook?.alerts ?? []).map((a) => `<details class="alert ${/Warning/.test(a.event) ? "warning" : ""}"><summary><b>${esc(a.event)}</b> ${a.ends ? t("until {time}", { time: timeName(Date.parse(a.ends)) }) : ""}</summary><p>${esc(a.text)}</p></details>`).join("")}
    ${outlook ? `<div class="forecast">${periods.map((p) => `<p><b>${esc(p.name)}.</b> ${esc(p.text)}</p>`).join("")}</div>` : missing("outlook")}
    ${r.stake ? `<figure><img src="${store.cameras?.saved ? `cams/stake-${r.id}.jpg` : `${r.stake}?t=${Math.floor(Date.now() / 600000)}`}" alt="${esc(t("Snow stake camera"))}: ${r.name}" loading="lazy"><figcaption>${t("Snow stake camera")}</figcaption></figure>` : ""}
    <nav>${link(r.links.report, t("Snow report"))} ${link(r.links.status, t("Lifts & terrain"))} ${link(r.links.cams, t("Resort cams"))} ${link(r.parking, t("Parking"))}</nav>
  </article>`;
}
