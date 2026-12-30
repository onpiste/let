export const TZ = "America/Los_Angeles";
const keyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit"
});
const hourFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: TZ,
  hour: "numeric",
  hourCycle: "h23"
});
export const dayKey = (ms) => keyFormat.format(ms);
export const hourOf = (ms) => Number(hourFormat.format(ms));
export const addDays = (key, n) => {
  const date = new Date(`${key}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
};

export const HOUR = 3600000;
