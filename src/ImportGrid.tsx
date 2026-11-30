import { useCallback, useMemo, type Ref } from "react";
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
import type { ImportRow } from "./validation";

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

function buildColumnDefs(headers: string[]): ColDef<ImportRow>[] {
  return headers.map((header, index): ColDef<ImportRow> => {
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

type ImportGridProps = {
  gridRef: Ref<AgGridReact<ImportRow>>;
  headers: string[];
  rows: ImportRow[];
  issuesOnly: boolean;
  getRowClass: (params: RowClassParams<ImportRow>) => string | undefined;
  onCellEditRequest: (event: CellEditRequestEvent<ImportRow>) => void;
};

export function ImportGrid({
  gridRef,
  headers,
  rows,
  issuesOnly,
  getRowClass,
  onCellEditRequest,
}: ImportGridProps) {
  const columnDefs = useMemo(() => buildColumnDefs(headers), [headers]);
  const isExternalFilterPresent = useCallback(() => issuesOnly, [issuesOnly]);

  return (
    <section className="review-grid" aria-label="Imported data">
      <AgGridReact<ImportRow>
        ref={gridRef}
        modules={modules}
        theme={theme}
        rowData={rows}
        getRowClass={getRowClass}
        columnDefs={columnDefs}
        defaultColDef={defaultColDef}
        readOnlyEdit
        onCellEditRequest={onCellEditRequest}
        isExternalFilterPresent={isExternalFilterPresent}
        doesExternalFilterPass={doesExternalFilterPass}
        animateRows={false}
        tooltipShowDelay={250}
      />
    </section>
  );
}
