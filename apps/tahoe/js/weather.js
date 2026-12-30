import { RESORTS } from "./config.js";
import { HOUR, TZ, addDays, dayKey } from "./dates.js";
import { getJson } from "./http.js";

// ---------- weather: { source, hours: [{ t, snow, rain, gust, temp, cloud }] } in ms, inches, mph, °F

async function openMeteo() {
  const points = RESORTS.flatMap((r) => [r.summit, r.base]);
  const list = (pick) => points.map(pick).join(",");
  const query = new URLSearchParams({
    latitude: list((p) => p.lat),
    longitude: list((p) => p.lon),
    elevation: list((p) => Math.round(p.ft * 0.3048)),
    hourly: "temperature_2m,rain,snowfall,cloud_cover,wind_gusts_10m",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    precipitation_unit: "inch",
    timezone: TZ,
    timeformat: "unixtime",
    past_days: "2",
    forecast_days: "10"
  });
  const all = await getJson(`https://api.open-meteo.com/v1/forecast?${query}`, {
    tries: 1
  });
  return Object.fromEntries(
    RESORTS.map((r, i) => {
      const top = all[i * 2].hourly;
      const base = all[i * 2 + 1].hourly;
      return [
        r.id,
        {
          source: "Open-Meteo",
          hours: top.time.map((s, h) => ({
            t: s * 1000,
            snow: top.snowfall[h] ?? 0,
            rain: base.rain[h] ?? 0,
            gust: top.wind_gusts_10m[h],
            temp: base.temperature_2m[h],
            cloud: base.cloud_cover[h] ?? 0
          }))
        }
      ];
    })
  );
}

// NWS values cover a span ("…/PT6H"): amounts are spread over it, the rest repeat.
function spread(series, convert, isAmount) {
  const out = new Map();
  for (const { validTime, value } of series?.values ?? []) {
    if (value === null) continue;
    const [start, span] = validTime.split("/");
    const [, days, hours] = /P(?:(\d+)D)?(?:T(\d+)H)?/.exec(span);
    const count = Number(days ?? 0) * 24 + Number(hours ?? 0);
    for (let h = 0; h < count; h++) {
      out.set(
        Date.parse(start) + h * HOUR,
        convert(value) / (isAmount ? count : 1)
      );
    }
  }
  return out;
}

async function nwsGrid(resort) {
  const { properties: p } = await getJson(
    `https://api.weather.gov/gridpoints/${resort.nws}`
  );
  const snow = spread(p.snowfallAmount, (mm) => mm / 25.4, true);
  const water = spread(p.quantitativePrecipitation, (mm) => mm / 25.4, true);
  const gust = spread(p.windGust, (kmh) => kmh / 1.609344);
  const temp = spread(p.temperature, (c) => c * 1.8 + 32);
  const cloud = spread(p.skyCover, (percent) => percent);
  // Snow amounts are only issued part of the way out; past that the total is unknown, not zero.
  const hours = [...temp.keys()]
    .filter((t) => gust.has(t))
    .toSorted((a, b) => a - b)
    .map((t) => ({
      t,
      snow: snow.get(t) ?? null,
      rain: snow.get(t) ? 0 : (water.get(t) ?? 0),
      gust: gust.get(t),
      temp: temp.get(t),
      cloud: cloud.get(t) ?? 0
    }));
  return { source: "NWS", hours };
}

export async function weather() {
  try {
    return await openMeteo();
  } catch {
    return Object.fromEntries(
      await Promise.all(RESORTS.map(async (r) => [r.id, await nwsGrid(r)]))
    );
  }
}

export async function outlook() {
  return Object.fromEntries(
    await Promise.all(
      RESORTS.map(async (r) => {
        const { lat, lon } = r.summit;
        const [forecast, alerts] = await Promise.all([
          getJson(`https://api.weather.gov/gridpoints/${r.nws}/forecast`),
          getJson(`https://api.weather.gov/alerts/active?point=${lat},${lon}`)
        ]);
        return [
          r.id,
          {
            periods: forecast.properties.periods.map((p) => ({
              name: p.name,
              start: p.startTime,
              text: p.detailedForecast
            })),
            alerts: alerts.features.map(({ properties: a }) => ({
              event: a.event,
              ends: a.ends ?? a.expires,
              severity: a.severity,
              text: (
                /WHAT\W*([\s\S]*?)(?=\n\s*\*|$)/.exec(
                  a.description ?? ""
                )?.[1] ??
                a.headline ??
                ""
              )
                .replace(/\s+/g, " ")
                .trim()
            }))
          }
        ];
      })
    )
  );
}

// ---------- measured snow depth, inches

export async function snotel() {
  const today = dayKey(Date.now());
  const query = new URLSearchParams({
    stationTriplets: RESORTS.map((r) => r.snotel.id).join(","),
    elements: "SNWD",
    duration: "HOURLY",
    beginDate: `${addDays(today, -4)} 00:00`,
    endDate: `${addDays(today, 1)} 00:00`
  });
  const stations = await getJson(
    `https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/data?${query}`
  );
  return Object.fromEntries(
    RESORTS.map((r) => {
      const values = (
        stations.find((s) => s.stationTriplet === r.snotel.id)?.data[0]
          ?.values ?? []
      ).filter((v) => typeof v.value === "number");
      const last = values.at(-1);
      if (!last) return [r.id, null];
      const stamp = (v) => Date.parse(`${v.date.replace(" ", "T")}Z`);
      const change = (hours) => {
        const then = values.findLast(
          (v) => stamp(v) <= stamp(last) - hours * HOUR
        );
        return then ? last.value - then.value : null;
      };
      return [
        r.id,
        { depth: last.value, at: last.date, day: change(24), three: change(72) }
      ];
    })
  );
}
