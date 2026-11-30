import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { CellEditRequestEvent, RowClassParams } from "ag-grid-community";
import type { AgGridReact } from "ag-grid-react";
import { countryReplacement } from "./country";
import { ImportGrid } from "./ImportGrid";
import { NormalizeCountryDialog } from "./NormalizeCountryDialog";
import {
  editCell,
  validateRows,
  type ImportResult,
  type ImportRow,
} from "./validation";
import "./App.css";

function App() {
  const [file, setFile] = useState<File>();
  const [result, setResult] = useState<ImportResult>();
  const [error, setError] = useState("");
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [changedRowCount, setChangedRowCount] = useState(0);
  const [affectedRowCount, setAffectedRowCount] = useState(0);
  const originalRows = useRef(new Map<ImportRow, string[]>());
  const gridRef = useRef<AgGridReact<ImportRow>>(null);
  const normalizeDialog = useRef<HTMLDialogElement>(null);
  const headers = result?.headers;
  const getRowClass = useCallback(
    ({ data }: RowClassParams<ImportRow>) =>
      data && originalRows.current.has(data) ? "changed-row" : undefined,
    [],
  );

  useEffect(() => {
    if (!file) return;

    const worker = new Worker(
      new URL("./import-data.worker.ts", import.meta.url),
      { type: "module" },
    );
    worker.onmessage = ({
      data,
    }: MessageEvent<ImportResult | { error: string }>) => {
      if ("error" in data) setError(data.error);
      else setResult(data);
      worker.terminate();
    };
    worker.onerror = () => {
      setError("The CSV import worker stopped unexpectedly.");
      worker.terminate();
    };
    worker.postMessage(file);
    return () => worker.terminate();
  }, [file]);

  const countryColumns = useMemo(
    () =>
      headers?.flatMap((header, index) =>
        header === "country" ? [index] : [],
      ) ?? [],
    [headers],
  );

  function trackChangedRow(row: ImportRow, original: string[]) {
    const changed = row.values.some((cell, index) => cell !== original[index]);
    if (changed) originalRows.current.set(row, original);
    else originalRows.current.delete(row);
    return changed;
  }

  function handleCellEdit({
    api,
    column,
    data,
    newValue,
    node,
  }: CellEditRequestEvent<ImportRow>) {
    const index = Number(column.getColId());
    const value = newValue ?? "";
    if (!result || !data || value === data.values[index]) return;

    const originals = originalRows.current;
    const wasChanged = originals.has(data);
    const original = originals.get(data) ?? data.values.slice();
    const issueDelta = editCell(result, data, index, value);
    const isChanged = trackChangedRow(data, original);
    setChangedRowCount(originals.size);
    if (wasChanged !== isChanged) api.redrawRows({ rowNodes: [node] });
    refreshEdits(api, issueDelta);
  }

  function refreshEdits(
    api: CellEditRequestEvent<ImportRow>["api"],
    issueDelta: number,
  ) {
    if (issueDelta) {
      setResult(
        (current) =>
          current && {
            ...current,
            issueCount: current.issueCount + issueDelta,
          },
      );
    }
    api.refreshCells({ force: true });
    if (api.isAnyFilterPresent()) api.onFilterChanged();
  }

  function confirmCountryNormalization() {
    const api = gridRef.current?.api;
    const dialog = normalizeDialog.current;
    if (!result || !api || !dialog) return;

    // Commit any active cell edit before counting rows with at least one replacement.
    api.stopEditing();
    let count = 0;
    for (const row of result.rows) {
      if (
        countryColumns.some((index) => countryReplacement(row.values[index]))
      ) {
        count++;
      }
    }
    // Render the count before the dialog opens and receives focus.
    flushSync(() => setAffectedRowCount(count));
    dialog.showModal();
  }

  function normalizeCountries() {
    const api = gridRef.current?.api;
    if (!result || !api) return;

    let issueDelta = 0;
    let edited = false;
    for (const row of result.rows) {
      for (const index of countryColumns) {
        const normalized = countryReplacement(row.values[index]);
        if (normalized === undefined) continue;

        // Keep the pre-edit snapshot even if an earlier manual or bulk edit changed this row.
        const original = originalRows.current.get(row) ?? row.values.slice();
        issueDelta += editCell(result, row, index, normalized);
        trackChangedRow(row, original);
        edited = true;
      }
    }
    if (!edited) return;

    // Refresh once after the batch so highlighting, issue totals, and filters reflect all edits.
    setChangedRowCount(originalRows.current.size);
    api.redrawRows();
    refreshEdits(api, issueDelta);
  }

  function undoAllChanges() {
    const api = gridRef.current?.api;
    if (!result || !api || !originalRows.current.size) return;

    // Discard any active edit, then revalidate the restored values to rebuild issue counts.
    api.stopEditing(true);
    const restored = validateRows(
      result.headers,
      result.rows.map((row) => originalRows.current.get(row) ?? row.values),
    );
    originalRows.current.clear();
    setResult(restored);
    setChangedRowCount(0);
  }

  return (
    <main className="import-review">
      <header>
        <h1>Import review</h1>
        <p role="status">
          {!file ? (
            "Choose a CSV to review."
          ) : result ? (
            `${result.rows.length.toLocaleString()} rows · ${result.issueCount.toLocaleString()} with issues`
          ) : error ? (
            "Import failed"
          ) : (
            <>
              <span className="import-spinner" aria-hidden="true" />
              Loading and validating {file.name}…
            </>
          )}
        </p>
      </header>
      <div className="review-tools">
        <label>
          CSV file
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => {
              const selectedFile = event.currentTarget.files?.[0];
              if (!selectedFile) return;
              originalRows.current.clear();
              setChangedRowCount(0);
              setResult(undefined);
              setError("");
              setIssuesOnly(false);
              setFile(selectedFile);
            }}
          />
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <div className="review-tools">
            <label>
              <input
                type="checkbox"
                checked={issuesOnly}
                onChange={(event) => setIssuesOnly(event.target.checked)}
              />
              Show only rows with issues
            </label>
            <p>Double-click a cell or press Enter to edit.</p>
            <div className="change-controls">
              <span role="status">
                {changedRowCount.toLocaleString()}{" "}
                {changedRowCount === 1 ? "changed row" : "changed rows"}
              </span>
              <button
                type="button"
                onClick={undoAllChanges}
                disabled={!changedRowCount}
              >
                Undo all changes
              </button>
            </div>
          </div>
          <div className="review-tools">
            {countryColumns.length > 0 && (
              <button
                type="button"
                onClick={confirmCountryNormalization}
                disabled={!result.rows.length}
              >
                Normalize country codes
              </button>
            )}
          </div>
          <NormalizeCountryDialog
            normalizeDialog={normalizeDialog}
            affectedRowCount={affectedRowCount}
            onConfirm={normalizeCountries}
          />
          <ImportGrid
            gridRef={gridRef}
            headers={result.headers}
            rows={result.rows}
            issuesOnly={issuesOnly}
            getRowClass={getRowClass}
            onCellEditRequest={handleCellEdit}
          />
        </>
      )}
    </main>
  );
}

export default App;
