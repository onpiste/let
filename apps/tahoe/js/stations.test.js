import { expect, test } from "vitest";

import { carStations } from "./stations.js";

const row = (status, name = "Nyack", lat = 39.3) => ({
  route: "I-80",
  dir: "East",
  name,
  lat,
  lon: -120.6,
  status
});

test("a truck row never hides the level for cars", () => {
  const stations = carStations([row("R-2"), row("MAX")]);
  expect(stations.map((s) => s.level)).toEqual([2]);
});

test("the strictest row at one spot counts", () => {
  const stations = carStations([row("R-0"), row("HT"), row("R-2")]);
  expect(stations.map((s) => s.level)).toEqual([4]);
});

test("an unused holding gate does not read as a clear road", () => {
  expect(carStations([row("R-0", "Echo Summit (Holding only)")])).toEqual([]);
});

test("an unknown code outranks clear and has no level", () => {
  const stations = carStations([row("R-0"), row("NEW")]);
  expect(stations.map((s) => s.level)).toEqual([null]);
});
