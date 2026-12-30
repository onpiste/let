import { getJson } from "./http.js";

// ---------- Caltrans, districts 3 and 10

// Caltrans drops connections when asked for several files at once, and stalls in storms.
// So requests go one by one, give up early, and a failed one goes to the back of the line.
let line = Promise.resolve();
function inLine(task) {
  const turn = line.then(task);
  line = turn.catch(() => null);
  return turn;
}
async function caltrans(kind, shape) {
  const lists = await Promise.all(
    [3, 10].map((d) =>
      getJson(
        `https://cwwp2.dot.ca.gov/data/d${d}/${kind}/${kind}StatusD${String(d).padStart(2, "0")}.json`,
        { tries: 6, timeout: 7000, turn: inLine }
      )
    )
  );
  return lists
    .flatMap((list) => list.data.map((row) => shape(row[kind])))
    .filter(Boolean);
}
// Written "true" in one district and "True" in the other.
const working = (c) => c.inService.toLowerCase() === "true";
const place = (l) => ({
  route: l.route,
  dir: l.direction,
  name: l.locationName,
  lat: Number(l.latitude),
  lon: Number(l.longitude)
});

export const chains = () =>
  caltrans(
    "cc",
    (c) =>
      working(c) && {
        ...place(c.location),
        status: c.statusData.status,
        since: `${c.statusData.statusTimestamp.statusDate} ${c.statusData.statusTimestamp.statusTime.slice(0, 5)}`
      }
  );

export const signs = () =>
  caltrans("cms", (c) => {
    const text = ["phase1", "phase2"]
      .map((phase) =>
        [1, 2, 3]
          .map((n) => c.message[phase]?.[`${phase}Line${n}`]?.trim())
          .filter(Boolean)
          .join("\n")
      )
      .filter(Boolean);
    return (
      working(c) &&
      c.message.display !== "Blank" &&
      text.length > 0 && { ...place(c.location), text }
    );
  });

export const closures = () =>
  caltrans(
    "lcs",
    ({ location: { begin, travelFlowDirection }, closure: c }) =>
      // 1097 = crew on scene, 1098 = picked up, 1022 = cancelled.
      c.code1097.isCode1097 === "true" &&
      c.code1098.isCode1098 !== "true" &&
      c.code1022.isCode1022 !== "true" && {
        route: begin.beginRoute,
        dir: travelFlowDirection,
        name: begin.beginLocationName,
        lat: Number(begin.beginLatitude),
        lon: Number(begin.beginLongitude),
        type: c.typeOfClosure,
        // The road itself, not a ramp or a rest area beside it.
        full:
          c.typeOfClosure === "Full" &&
          !/ramp|rest area|connector/i.test(c.facility),
        facility: c.facility,
        work: c.typeOfWork,
        lanes: c.lanesClosed,
        delay: Number(c.estimatedDelay) || 0
      }
  );

export const cameras = () =>
  caltrans("cctv", (c) => {
    const image = c.imageData.static;
    return (
      working(c) &&
      image.currentImageURL && {
        ...place(c.location),
        image: image.currentImageURL,
        every: Number(image.referenceImageUpdateFrequency) || 15,
        past: Array.from(
          { length: 12 },
          (_, i) =>
            image[`referenceImage${i + 1}UpdatesAgoURL`] ??
            image[`referenceImage${i + 1}UpdateAgoURL`]
        ).filter(Boolean)
      }
    );
  });
