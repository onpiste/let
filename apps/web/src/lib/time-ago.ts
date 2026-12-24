const UNITS = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60]
] as const;

const relative = new Intl.RelativeTimeFormat("en", {
  numeric: "auto",
  style: "short"
});

/** "5 min. ago", "yesterday": how long ago an ISO timestamp was. */
export function timeAgo(iso: string) {
  const seconds = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return "just now";
}
