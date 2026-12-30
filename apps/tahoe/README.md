# Tahoe ski conditions

One static page for picking between Northstar, Heavenly and Kirkwood and
driving there from the Bay Area. It stands alone: no build, no server, no keys,
and nothing shared with Cot. Not part of the Cot deployment.

Run it with `python3 -m http.server` in this folder. To publish it, upload
the folder to any static host. Tests: `bunx vitest run apps/tahoe`.

| File           | Job                                                   |
| -------------- | ----------------------------------------------------- |
| `js/config.js` | Resorts, routes, pass blackout dates (update yearly)  |
| `js/data.js`   | Reads the public feeds, with retries                  |
| `js/roads.js`  | Places Caltrans stations and cameras along each route |
| `js/charts.js` | Hourly charts and daily totals                        |
| `js/i18n.js`   | Chinese text                                          |

Sources: Open-Meteo (falls back to the National Weather Service when its free
quota is used up), NWS alerts and text, USDA SNOTEL, Caltrans, OpenStreetMap.

The resorts' lift and closure status and live drive times aren't here: those
need a server, because their sources don't allow browser requests.

A host that blocks outside requests can ship a `snapshot.json` next to the
page; it is then shown with a clear "saved copy" notice.
