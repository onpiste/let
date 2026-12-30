// Loads every source and keeps the latest copy of each.
import { cameras, chains, closures, signs } from "./caltrans.js";
import { outlook, snotel, weather } from "./weather.js";

const MINUTE = 60000;
const SOURCES = {
  weather: [weather, 30],
  outlook: [outlook, 15],
  snotel: [snotel, 30],
  chains: [chains, 5],
  signs: [signs, 5],
  closures: [closures, 5],
  cameras: [cameras, 60]
};
// name -> { data, at, saved, failed }
export const store = {};
let snapshot;
// An optional saved copy, for hosts that block live requests. Always shown with its time.
const loadSnapshot = () =>
  (snapshot ??= fetch("snapshot.json")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null));

async function loadOne(name, force) {
  const [read, minutes] = SOURCES[name];
  const have = store[name];
  if (
    !force &&
    have?.at &&
    !have.saved &&
    Date.now() - have.at < minutes * MINUTE
  )
    return;
  try {
    store[name] = { data: await read(), at: Date.now() };
  } catch {
    if (have?.data) {
      have.failed = true;
      return;
    }
    const saved = await loadSnapshot();
    store[name] = saved?.[name]
      ? { data: saved[name].data, at: saved[name].at, saved: true }
      : { failed: true };
  }
}
export const loadAll = (onChange, force = false) =>
  Promise.all(
    Object.keys(SOURCES).map((name) =>
      loadOne(name, force).then(() => onChange(name))
    )
  );
