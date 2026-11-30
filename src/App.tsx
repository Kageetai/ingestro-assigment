import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CellStyleModule,
  ClientSideRowModelModule,
  ExternalFilterModule,
  RenderApiModule,
  TextEditorModule,
  TextFilterModule,
  TooltipModule,
  themeQuartz,
  type CellEditRequestEvent,
  type ColDef,
  type IRowNode,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { editCell, type ImportResult, type ImportRow } from "./validation";
import "./App.css";

const modules = [
  CellStyleModule,
  ClientSideRowModelModule,
  ExternalFilterModule,
  RenderApiModule,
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
  const headers = result?.headers;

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

  const isExternalFilterPresent = useCallback(() => issuesOnly, [issuesOnly]);

  function handleCellEdit({
    api,
    column,
    data,
    newValue,
  }: CellEditRequestEvent<ImportRow>) {
    const index = Number(column.getColId());
    const value = newValue ?? "";
    if (!result || !data || value === data.values[index]) return;

    const issueDelta = editCell(result, data, index, value);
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
          </div>
          <section className="review-grid" aria-label="Imported data">
            <AgGridReact<ImportRow>
              modules={modules}
              theme={theme}
              rowData={result.rows}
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
