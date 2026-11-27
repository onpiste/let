// Thursday, May 23, 2024
export function formatDate(dateStr: string): string {
  // Support both YYYY-MM-DD and DD-MM-YYYY formats
  const parts = dateStr.split("-").map(Number);
  let year: number, month: number, day: number;

  if (parts[0] && parts[0] > 1000) {
    // YYYY-MM-DD format
    year = parts[0] ?? 0;
    month = parts[1] ?? 1;
    day = parts[2] ?? 1;
  } else {
    // DD-MM-YYYY format
    day = parts[0] ?? 1;
    month = parts[1] ?? 1;
    year = parts[2] ?? 0;
  }

  const date = new Date(year, month - 1, day);

  const options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  };

  return date.toLocaleDateString("en-US", options);
}

export function stringToDate(date: string) {
  // Support both YYYY-MM-DD and DD-MM-YYYY formats
  const parts = date.split("-").map(Number);
  let year: number, month: number, day: number;

  if (parts[0] && parts[0] > 1000) {
    // YYYY-MM-DD format
    year = parts[0] ?? 0;
    month = parts[1] ?? 1;
    day = parts[2] ?? 1;
  } else {
    // DD-MM-YYYY format
    day = parts[0] ?? 1;
    month = parts[1] ?? 1;
    year = parts[2] ?? 0;
  }

  return new Date(year, month - 1, day);
}
