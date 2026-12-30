// Places Caltrans stations, closures, signs and cameras on each route.
import { ROUTES } from "./config.js";
import { store } from "./data.js";
import { carStations } from "./stations.js";

// Road shapes as [lat, lon], from OpenStreetMap through OSRM (ODbL), simplified.
export const LINES = await fetch("routes.json").then((r) => r.json());

const MILES_PER_DEGREE = 69.05;
function measure(line) {
  let total = 0;
  return line.map((point, i) => {
    if (i > 0) total += distance(line[i - 1], point);
    return total;
  });
}
const shrink = (lat) => Math.cos((lat * Math.PI) / 180);
const distance = (a, b) =>
  Math.hypot((b[1] - a[1]) * shrink(a[0]), b[0] - a[0]) * MILES_PER_DEGREE;
const MILES = Object.fromEntries(
  Object.entries(LINES).map(([id, line]) => [id, measure(line)])
);
export const routeMiles = (id) => MILES[id].at(-1);

// The mile where a point meets the route, or null when it is off the route.
function mileOn(id, { lat, lon }, reach = 0.4) {
  const line = LINES[id];
  let best = { off: reach, mile: null };
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const k = shrink(a[0]);
    const [dx, dy] = [(b[1] - a[1]) * k, b[0] - a[0]];
    const share =
      ((lon - a[1]) * k * dx + (lat - a[0]) * dy) / (dx * dx + dy * dy || 1);
    const u = Math.max(0, Math.min(1, share));
    const off =
      Math.hypot((lon - a[1]) * k - u * dx, lat - a[0] - u * dy) *
      MILES_PER_DEGREE;
    if (off < best.off)
      best = {
        off,
        mile: MILES[id][i - 1] + u * (MILES[id][i] - MILES[id][i - 1])
      };
  }
  return best.mile;
}

const OPPOSITE = { East: "West", West: "East", North: "South", South: "North" };
const heading = (route, item) => {
  const up = route.up[item.route];
  return item.dir === up ? "up" : item.dir === OPPOSITE[up] ? "down" : "both";
};
function along(route, items) {
  return (
    (items ?? [])
      .filter((item) => route.up[item.route])
      // oxlint-disable-next-line oxc/no-map-spread -- one item can be on several routes
      .map((item) => ({
        ...item,
        mile: mileOn(route.id, item),
        way: heading(route, item)
      }))
      .filter((item) => item.mile !== null)
      .toSorted((a, b) => a.mile - b.mile)
  );
}

export function roadReport(routeId) {
  const route = ROUTES.find((r) => r.id === routeId);
  const stations = carStations(along(route, store.chains?.data));
  const closures = along(route, store.closures?.data);
  const onWay = (way) => (item) => item.way === way || item.way === "both";
  const worst = (way) => {
    const levels = stations
      .filter(onWay(way))
      .map((s) => s.level)
      .filter((l) => l !== null);
    if (closures.some((c) => c.full && onWay(way)(c))) levels.push(5);
    return levels.length > 0 ? Math.max(...levels) : null;
  };
  return {
    route,
    stations,
    closures,
    onWay,
    up: worst("up"),
    down: worst("down"),
    signs: along(route, store.signs?.data).filter(onWay("up")),
    cameras: along(route, store.cameras?.data)
  };
}
