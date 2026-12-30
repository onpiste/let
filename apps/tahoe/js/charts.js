// Hourly panels: snowfall bars above, the summit gust line below, one shared time axis.
import { addDays, dayKey, hourOf } from "./dates.js";
import { t } from "./i18n.js";

const [LEFT, SNOW_TOP, SNOW_BASE, GUST_TOP, GUST_BASE, HEIGHT] = [
  34, 18, 88, 112, 192, 214
];

export function drawHours(host, resort, hours, { dayName, timeName }) {
  const width = Math.max(280, host.clientWidth);
  const from = hours[0].t;
  const span = hours.at(-1).t + 3600000 - from;
  const x = (ms) => LEFT + ((ms - from) / span) * (width - LEFT - 6);
  const step = x(from + 3600000) - x(from);
  const topSnow = Math.max(
    1,
    Math.ceil(Math.max(...hours.map((h) => h.snow ?? 0)))
  );
  const topGust = Math.max(
    80,
    Math.ceil(Math.max(...hours.map((h) => h.gust)) / 20) * 20
  );
  const ySnow = (v) => SNOW_BASE - (v / topSnow) * (SNOW_BASE - SNOW_TOP);
  const yGust = (v) => GUST_BASE - (v / topGust) * (GUST_BASE - GUST_TOP);

  const days = hours.filter((h) => hourOf(h.t) === 0);
  const roomy = (width - LEFT) / (days.length + 1) > 54;
  const parts = [
    ...hours
      .filter((h) => hourOf(h.t) < 7 || hourOf(h.t) >= 17)
      .map(
        (h) =>
          `<rect class="night" x="${x(h.t)}" y="${SNOW_TOP}" width="${step + 0.3}" height="${GUST_BASE - SNOW_TOP}"/>`
      ),
    ...[0, topSnow].map(
      (v) =>
        `<line class="grid" x1="${LEFT}" x2="${width}" y1="${ySnow(v)}" y2="${ySnow(v)}"/><text x="${LEFT - 6}" y="${ySnow(v) + 4}" text-anchor="end">${v}</text>`
    ),
    ...[0, topGust / 2, topGust].map(
      (v) =>
        `<line class="grid" x1="${LEFT}" x2="${width}" y1="${yGust(v)}" y2="${yGust(v)}"/><text x="${LEFT - 6}" y="${yGust(v) + 4}" text-anchor="end">${v}</text>`
    ),
    ...hours
      .filter((h) => h.snow > 0)
      .map(
        (h) =>
          `<rect class="snow" x="${x(h.t) + 0.5}" y="${ySnow(h.snow)}" width="${Math.max(1, step - 1)}" height="${SNOW_BASE - ySnow(h.snow)}"/>`
      ),
    `<line class="hold" x1="${LEFT}" x2="${width}" y1="${yGust(resort.hold)}" y2="${yGust(resort.hold)}"/>`,
    `<path class="gust" d="M${hours.map((h) => `${x(h.t + 1800000).toFixed(1)},${yGust(h.gust).toFixed(1)}`).join("L")}"/>`,
    ...days.map((h, i) =>
      roomy || i % 2 === 0
        ? `<text class="day" x="${x(h.t) + 3}" y="${HEIGHT - 4}">${dayName(dayKey(h.t))}</text>`
        : ""
    ),
    `<line class="now" x1="${x(Date.now())}" x2="${x(Date.now())}" y1="${SNOW_TOP}" y2="${GUST_BASE}"/>`,
    `<line class="cursor" y1="${SNOW_TOP}" y2="${GUST_BASE}" hidden/>`
  ];
  host.innerHTML = `<svg viewBox="0 0 ${width} ${HEIGHT}" height="${HEIGHT}" role="img" aria-label="${resort.name}: ${t("Hourly snow and summit wind")}">${parts.join("")}</svg>`;

  const out = host.previousElementSibling.querySelector("output");
  const cursor = host.querySelector(".cursor");
  // The host is drawn anew each time, so these never pile up.
  host.addEventListener("pointermove", (event) => {
    const ms =
      from +
      ((event.clientX - host.getBoundingClientRect().left - LEFT) /
        (width - LEFT - 6)) *
        span;
    const hour = hours.find((h) => ms >= h.t && ms < h.t + 3600000);
    if (!hour) return;
    cursor.removeAttribute("hidden");
    for (const end of ["x1", "x2"])
      cursor.setAttribute(end, x(hour.t + 1800000));
    out.textContent = `${timeName(hour.t)} · ${hour.snow === null ? "–" : hour.snow.toFixed(1)} in/h · ${Math.round(hour.gust)} mph · ${Math.round(hour.temp)}°F`;
  });
  host.addEventListener("pointerleave", () => {
    cursor.setAttribute("hidden", "");
    out.textContent = "";
  });
}

const CLOUD =
  '<path d="M7 18h10a4 4 0 0 0 .6-7.9A6 6 0 0 0 6 11.2A3.5 3.5 0 0 0 7 18z"/>';
const SUN =
  '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4l1.4-1.4M17 7l1.4-1.4"/>';
const SKY = {
  clear: SUN,
  partly: `<circle cx="17" cy="7" r="3"/>${CLOUD}`,
  cloudy: CLOUD,
  snow: `<g transform="translate(0 -4)">${CLOUD}</g><path d="M8 18v.01M12 18v.01M16 18v.01M10 21v.01M14 21v.01" stroke-width="2.5"/>`,
  rain: `<g transform="translate(0 -4)">${CLOUD}</g><path d="M9 17l-1 4M13 17l-1 4M17 17l-1 4"/>`
};
export const skyIcon = (sky) =>
  `<svg class="sky ${sky}" viewBox="0 0 24 24" aria-hidden="true">${SKY[sky]}</svg>`;

export function dayWeather(hours, key) {
  const day = hours.filter((h) => dayKey(h.t) === key);
  // A day the forecast only just reaches would read as calm.
  if (day.length === 0 || (day.length < 18 && key !== dayKey(Date.now())))
    return null;
  const sum = (name) => day.reduce((total, h) => total + (h[name] ?? 0), 0);
  const lifts = day.filter((h) => hourOf(h.t) >= 9 && hourOf(h.t) < 16);
  const snow =
    day.some((h) => h.snow === null) && sum("snow") === 0 ? null : sum("snow");
  const rain = sum("rain");
  const cloud = sum("cloud") / day.length;
  const sky =
    snow >= 0.1
      ? "snow"
      : rain >= 0.05
        ? "rain"
        : cloud > 70
          ? "cloudy"
          : cloud > 30
            ? "partly"
            : "clear";
  return {
    snow,
    rain,
    sky,
    gust: lifts.length > 0 ? Math.max(...lifts.map((h) => h.gust)) : null,
    high: Math.max(...day.map((h) => h.temp)),
    low: Math.min(...day.map((h) => h.temp))
  };
}
export const nextDays = (count) =>
  Array.from({ length: count }, (_, i) => addDays(dayKey(Date.now()), i));
