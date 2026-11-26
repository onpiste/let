/** CSV generation for the scraper's accumulated rows. */

function toCsv(fields: string[], rows: string[][]) {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return [fields, ...rows].map((row) => row.map(escape).join(",")).join("\n");
}

export function downloadCsv(fields: string[], rows: string[][]) {
  const blob = new Blob([toCsv(fields, rows)], {
    type: "text/csv;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "cot-table.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
