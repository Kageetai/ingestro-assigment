import Papa from "papaparse";
import { validateRows } from "./validation";

self.onmessage = async ({ data: file }: MessageEvent<File>) => {
  let csv: string;
  try {
    csv = await file.text();
  } catch {
    self.postMessage({ error: "The selected file could not be read." });
    return;
  }

  const { data, errors } = Papa.parse<string[]>(csv);
  const error = errors.find(({ code }) => code !== "UndetectableDelimiter");
  if (error) {
    self.postMessage({ error: error.message });
    return;
  }
  const isBlank = (row: string[]) => row.length === 1 && row[0] === "";
  const headerIndex = data.findIndex((row) => !isBlank(row));
  if (headerIndex === -1) {
    self.postMessage({ error: "The CSV does not contain a header row." });
    return;
  }
  const headers = data[headerIndex];
  // Papa emits an empty record after the final line break.
  if (/[\r\n]$/.test(csv) && isBlank(data[data.length - 1])) data.pop();
  const rows = data
    .slice(headerIndex + 1)
    .filter((row) => headers.length === 1 || !isBlank(row));
  const mismatchedRow = rows.findIndex((row) => row.length !== headers.length);
  if (mismatchedRow !== -1) {
    self.postMessage({
      error: `Data row ${mismatchedRow + 1} has a different number of columns than the header.`,
    });
    return;
  }
  self.postMessage(validateRows(headers, rows));
};
