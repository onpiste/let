// Everything specific to these three resorts, their roads and this season.
const site = (host) => {
  const base = `https://www.${host}/the-mountain/mountain-conditions/`;
  return {
    status: `${base}terrain-and-lift-status.aspx`,
    report: `${base}snow-and-weather-report.aspx`,
    cams: `${base}mountain-cams.aspx`
  };
};

// `hold` is the summit gust (mph) from which lifts often stop.
export const RESORTS = [
  {
    id: "northstar",
    name: "Northstar",
    hold: 60,
    base: { lat: 39.2747, lon: -120.1206, ft: 6330 },
    summit: { lat: 39.2635, lon: -120.133, ft: 8610 },
    nws: "REV/32,96",
    snotel: { id: "834:CA:SNTL", name: "Truckee #2", ft: 6500 },
    stake: "https://player.brownrice.com/snapshot/northstarsnowstake",
    parking: "https://www.parknorthstar.com",
    links: site("northstarcalifornia.com")
  },
  {
    id: "heavenly",
    name: "Heavenly",
    hold: 45,
    base: { lat: 38.9353, lon: -119.94, ft: 6565 },
    summit: { lat: 38.917, lon: -119.902, ft: 10067 },
    nws: "REV/37,80",
    snotel: { id: "518:CA:SNTL", name: "Heavenly Valley", ft: 8540 },
    parking: "https://www.parkheavenly.com",
    links: site("skiheavenly.com")
  },
  {
    id: "kirkwood",
    name: "Kirkwood",
    hold: 45,
    base: { lat: 38.6847, lon: -120.0667, ft: 7800 },
    summit: { lat: 38.6667, lon: -120.08, ft: 9876 },
    nws: "STO/91,63",
    snotel: { id: "1067:CA:SNTL", name: "Carson Pass", ft: 8360 },
    stake: "https://player.brownrice.com/snapshot/kirkwoodsnowstake",
    parking: "https://www.parkkirkwood.com",
    links: site("kirkwood.com")
  }
];

// `up` is the signed direction that leads to the resort on each highway.
export const ROUTES = [
  {
    id: "northstar",
    resort: "northstar",
    name: "I-80 → SR-267",
    from: "Auburn",
    up: { "I-80": "East", "SR-267": "South" }
  },
  {
    id: "heavenly",
    resort: "heavenly",
    name: "US-50",
    from: "Shingle Springs",
    up: { "US-50": "East" }
  },
  {
    id: "kirkwood",
    resort: "kirkwood",
    name: "SR-88 (Carson Spur)",
    from: "Jackson",
    up: { "SR-88": "East" }
  },
  {
    id: "kirkwood-east",
    resort: "kirkwood",
    name: "US-50 → SR-89 → SR-88",
    from: "Shingle Springs",
    up: { "US-50": "East", "SR-89": "South", "SR-88": "West" }
  }
];

// epicpass.com/info/peak-restricted-dates.aspx, checked 2026-12-30.
const range = (month, from, to) =>
  Array.from(
    { length: to - from + 1 },
    (_, i) => `${month}-${String(from + i).padStart(2, "0")}`
  );
export const HOLIDAYS = [
  ...range("2026-11", 27, 28),
  ...range("2026-12", 26, 31),
  "2027-01-16",
  ...range("2027-02", 13, 14)
];
export const PASSES = [
  { id: "epic", name: "Epic Pass" },
  { id: "military", name: "Epic Military Pass" },
  { id: "local", name: "Epic Local Pass", holidays: true },
  { id: "tahoe-local", name: "Tahoe Local Pass", holidays: true },
  {
    id: "tahoe-value",
    name: "Tahoe Value Pass",
    holidays: true,
    saturdays: ["northstar", "kirkwood"]
  },
  { id: "day", name: "Epic Day Pass (restricted)", holidays: true }
];

export const ACCOUNTS = [
  {
    x: "CaltransDist3",
    name: "Caltrans District 3",
    about: "I-80, US-50, SR-89, SR-267"
  },
  {
    x: "CaltransDist10",
    name: "Caltrans District 10",
    about: "SR-88",
    resort: "kirkwood"
  },
  {
    x: "CHP_Truckee",
    name: "CHP Truckee",
    about: "I-80, SR-89, SR-267",
    resort: "northstar"
  },
  { x: "NWSReno", name: "NWS Reno", about: "Tahoe" },
  {
    x: "NWSSacramento",
    name: "NWS Sacramento",
    about: "West slope of the Sierra"
  }
];
