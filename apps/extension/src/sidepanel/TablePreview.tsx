/** The first rows of the accumulated table. */

const PREVIEW_ROWS = 8;

export function TablePreview({
  fields,
  rows
}: {
  fields: string[];
  rows: string[][];
}) {
  if (fields.length === 0) return null;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {fields.map((field, index) => (
              <th key={index}>{field || " "}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, PREVIEW_ROWS).map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
