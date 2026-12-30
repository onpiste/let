import { store } from "./data.js";
// Small helpers for text, links and times.
import { TZ, dayKey } from "./dates.js";
import { lang, t } from "./i18n.js";

export const $ = (id) => document.getElementById(id);
export const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const link = (url, text) =>
  `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
const format = (options) => (ms) =>
  new Intl.DateTimeFormat(lang.zh ? "zh-CN" : "en-US", {
    timeZone: TZ,
    ...options
  }).format(ms);
export const timeName = (ms) =>
  format({ weekday: "short", hour: "numeric", minute: "2-digit" })(ms);
export const stampName = (ms) =>
  format({
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  })(ms);
const noon = (key) => Date.parse(`${key}T20:00:00Z`);
export const shortDate = (key) =>
  `${Number(key.slice(5, 7))}/${Number(key.slice(8))}`;
export const weekday = (key) =>
  key === dayKey(Date.now())
    ? t("Today")
    : format({ weekday: "short" })(noon(key));
export const inches = (n) =>
  n === null || n === undefined
    ? "–"
    : n > 0 && n < 1
      ? n.toFixed(1)
      : String(Math.round(n));
export const signed = (n) => (n === null ? "–" : `${n > 0 ? "+" : ""}${n} in`);

// What a section shows when its source has nothing to draw.
export const missing = (name) =>
  `<p class="note">${esc(t(store[name]?.failed ? "Couldn't load this. It will try again in 5 minutes." : "Loading…"))}</p>`;
