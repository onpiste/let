// What Caltrans chain-control codes mean for cars.
const LEVELS = {
  "R-0": 0,
  "R-1": 1,
  "R-2": 2,
  "R-3": 3,
  HT: 4,
  RC: 5,
  "ROAD CLOSED": 5
};
const TRUCKS = new Set(["MAX", "MIN", "TS", "TTA", "TTSD"]);
export const LEVEL_NAMES = ["R0", "R1", "R2", "R3", "Held", "Closed"];
// An unknown code gives null, so it never reads as clear.
const levelOf = (status) => LEVELS[status] ?? null;

// One station has several rows: cars, trucks, spare entries. Truck rows say nothing about cars, and
// "no controls" at a gate only used for holding traffic says nothing about the road. Of the rest at
// one spot, the strictest counts.
export function carStations(rows) {
  const spots = new Map();
  for (const row of rows) {
    if (TRUCKS.has(row.status)) continue;
    const station = { ...row, level: levelOf(row.status) };
    if (station.level === 0 && /(holding|ecc) only/i.test(row.name)) continue;
    const spot = `${row.route} ${row.dir} ${row.lat} ${row.lon}`;
    const have = spots.get(spot);
    if (!have || (station.level ?? 0.5) > (have.level ?? 0.5))
      spots.set(spot, station);
  }
  return [...spots.values()];
}
