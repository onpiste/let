// The picked route on OpenStreetMap, coloured by chain level going up.
import { LINES } from "./roads.js";

let map;
let layer;
let shown;
const css = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export function drawMap({ route, stations, closures, cameras }, resort) {
  const L = globalThis.L;
  const host = document.getElementById("map");
  host.hidden = !L;
  if (!L) return;
  if (!map) {
    map = L.map(host, { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 17,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  layer.clearLayers();
  const line = LINES[route.id];
  L.polyline(line, { color: "#fff", weight: 9 }).addTo(layer);
  L.polyline(line, { color: "#1b6ec2", weight: 5 }).addTo(layer);
  const label = (text) => {
    const node = document.createElement("span");
    node.textContent = text;
    return node;
  };
  for (const c of cameras)
    L.circleMarker([c.lat, c.lon], {
      radius: 4,
      color: "#fff",
      weight: 1.5,
      fillColor: "#1b6ec2",
      fillOpacity: 1
    })
      .bindTooltip(label(c.name))
      .addTo(layer);
  for (const s of stations.filter((item) => item.way !== "down")) {
    L.circleMarker([s.lat, s.lon], {
      radius: 8,
      color: "#fff",
      weight: 2,
      fillColor: css(`--l${s.level ?? "none"}`),
      fillOpacity: 1
    })
      .bindTooltip(label(`${s.name}: ${s.status}`))
      .addTo(layer);
  }
  for (const c of closures.filter((item) => item.full)) {
    L.marker([c.lat, c.lon], {
      icon: L.divIcon({ className: "shut", html: "×", iconSize: [24, 24] })
    })
      .bindTooltip(label(`${c.name}: ${c.work}`))
      .addTo(layer);
  }
  L.circleMarker(line.at(-1), { radius: 1, opacity: 0 })
    .bindTooltip(label(resort), { permanent: true, direction: "top" })
    .addTo(layer);
  if (shown !== route.id)
    map.fitBounds(L.latLngBounds(line), { padding: [24, 24] });
  shown = route.id;
}
