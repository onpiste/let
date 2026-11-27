import { Check, FileSpreadsheet } from "lucide-react";

interface ScraperResultProps {
  scraperId: string;
  rowCount: number;
  pageCount: number;
  csv: string;
  xlsx: string;
}

export function ScraperResult({ scraperId, rowCount, pageCount, csv, xlsx }: ScraperResultProps) {
  const downloadCSV = () => {
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "scraped-data.csv");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const downloadXLSX = () => {
    // For now, download as CSV since we don't have SheetJS integrated
    // In production, you would convert the xlsx ArrayBuffer to a blob
    const blob = new Blob([csv], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", "scraped-data.xlsx");
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="scraper-result bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4 my-4">
      {/* Header */}
      <div className="result-header flex items-center mb-4">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 bg-green-100 dark:bg-green-900 rounded-full flex items-center justify-center">
            <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
          </div>
          <h4 className="text-lg font-semibold text-gray-900 dark:text-white">Scraping Complete</h4>
        </div>
      </div>

      {/* Stats */}
      <div className="result-stats mb-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
            <div className="text-sm text-gray-600 dark:text-gray-400">Total Rows</div>
            <div className="text-xl font-semibold text-gray-900 dark:text-white">
              {rowCount.toLocaleString()}
            </div>
          </div>
          <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
            <div className="text-sm text-gray-600 dark:text-gray-400">Pages Scraped</div>
            <div className="text-xl font-semibold text-gray-900 dark:text-white">{pageCount}</div>
          </div>
        </div>
      </div>

      {/* Download Buttons */}
      <div className="download-section">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="text-xs text-gray-600 dark:text-gray-400">Download your data:</div>
          <div className="flex gap-2">
            <button
              onClick={downloadCSV}
              className="p-2 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
              title="Download CSV"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
            <button
              onClick={downloadXLSX}
              className="p-2 text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 transition-colors"
              title="Download Excel"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
