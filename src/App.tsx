import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  CellStyleModule,
  ClientSideRowModelModule,
  ExternalFilterModule,
  RenderApiModule,
  RowApiModule,
  RowStyleModule,
  TextEditorModule,
  TextFilterModule,
  TooltipModule,
  themeQuartz,
  type CellEditRequestEvent,
  type ColDef,
  type IRowNode,
  type RowClassParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import {
  editCell,
  normalizeCountry,
  validateRows,
  type ImportResult,
  type ImportRow,
} from "./validation";
import "./App.css";

const modules = [
  CellStyleModule,
  ClientSideRowModelModule,
  ExternalFilterModule,
  RenderApiModule,
  RowApiModule,
  RowStyleModule,
  TextEditorModule,
  TextFilterModule,
  TooltipModule,
];
const defaultColDef: ColDef<ImportRow> = {
  filter: "agTextColumnFilter",
  cellDataType: "text",
  editable: true,
  cellEditor: "agTextCellEditor",
};
const theme = themeQuartz.withParams({
  accentColor: "#315bd4",
  borderColor: "#dde3ed",
  fontFamily: "inherit",
  headerBackgroundColor: "#f3f6fb",
  oddRowBackgroundColor: "#fafbfd",
});

const doesExternalFilterPass = ({ data }: IRowNode<ImportRow>) =>
  Boolean(data?.issues);

function buildColumnDefs(headers: string[] | undefined): ColDef<ImportRow>[] {
  return (headers ?? []).map((header, index): ColDef<ImportRow> => {
    const issueFor = (row?: ImportRow) => row?.issues?.[index];
    return {
      colId: String(index),
      headerName: header,
      valueGetter: ({ data }) => data?.values[index],
      flex: header === "email" ? 2 : 1,
      minWidth: header === "email" ? 235 : 125,
      cellClassRules: {
        "invalid-cell": ({ data }) => Boolean(issueFor(data)),
      },
      tooltipValueGetter: ({ data }) => issueFor(data),
    };
  });
}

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

  const columnDefs = useMemo(() => buildColumnDefs(headers), [headers]);
  const countryColumns = useMemo(
    () =>
      headers?.flatMap((header, index) =>
        header === "country" ? [index] : [],
      ) ?? [],
    [headers],
  );

  const isExternalFilterPresent = useCallback(() => issuesOnly, [issuesOnly]);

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
          <dialog
            ref={normalizeDialog}
            className="normalize-dialog"
            aria-labelledby="normalize-title"
            aria-describedby="normalize-description"
            onClose={({ currentTarget }) => {
              const confirmed = currentTarget.returnValue === "normalize";
              currentTarget.returnValue = "";
              if (confirmed) normalizeCountries();
            }}
          >
            <h2 id="normalize-title">Normalize country codes?</h2>
            <p id="normalize-description">
              {affectedRowCount === 0
                ? "No country codes need normalization."
                : `This will replace country values in ${affectedRowCount.toLocaleString()} ${affectedRowCount === 1 ? "row" : "rows"} with uppercase two-letter country codes.`}
            </p>
            <form method="dialog">
              <button value="cancel">
                {affectedRowCount ? "Cancel" : "Close"}
              </button>
              {affectedRowCount > 0 && (
                <button value="normalize">Normalize</button>
              )}
            </form>
          </dialog>
          <section className="review-grid" aria-label="Imported data">
            <AgGridReact<ImportRow>
              ref={gridRef}
              modules={modules}
              theme={theme}
              rowData={result.rows}
              getRowClass={getRowClass}
              columnDefs={columnDefs}
              defaultColDef={defaultColDef}
              readOnlyEdit
              onCellEditRequest={handleCellEdit}
              isExternalFilterPresent={isExternalFilterPresent}
              doesExternalFilterPass={doesExternalFilterPass}
              animateRows={false}
              tooltipShowDelay={250}
            />
          </section>
        </>
      )}
    </main>
  );
}

export default App;

function countryReplacement(value: string) {
  const normalized = normalizeCountry(value);
  return normalized === value ? undefined : normalized;
}
