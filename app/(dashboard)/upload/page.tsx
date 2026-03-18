"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  parseFileToSheets,
  UploadedSheet,
  SheetSource,
} from "../../../lib/upload/parsers";
import { importGoogleSheet } from "../../../lib/upload/googleSheets";

interface UploadSourceMeta {
  sourceType: "file" | "google";
  originalName?: string;
  googleUrl?: string;
  uploadedAt: string;
}

interface UploadState {
  sheets: UploadedSheet[];
  selectedSheetId?: string;
  selectedSheetIds: string[];
  meta?: UploadSourceMeta;
  parseError?: string | null;
  isLoading: boolean;
}

const MAX_PREVIEW_ROWS = 100;

const formatSourceLabel = (source: SheetSource): string => {
  if (source === "excel") return "Excel";
  if (source === "csv") return "CSV";
  return "Google";
};

const formatRowCount = (rows: unknown[][]): string => {
  if (!rows.length) return "0 rows";
  const dataRows = Math.max(rows.length - 1, 0);
  return `${dataRows.toLocaleString()} row${dataRows === 1 ? "" : "s"}`;
};

interface UploadPageProps {
  onDatasetReady?: (payload: {
    sheets: UploadedSheet[];
    meta: UploadSourceMeta;
  }) => void;
}

export default function UploadPage({ onDatasetReady }: UploadPageProps) {
  const router = useRouter();
  const [state, setState] = useState<UploadState>({
    sheets: [],
    selectedSheetId: undefined,
    selectedSheetIds: [],
    meta: undefined,
    parseError: null,
    isLoading: false,
  });

  const [googleUrl, setGoogleUrl] = useState("");

  const selectedSheet = useMemo(
    () => state.sheets.find((sheet) => sheet.id === state.selectedSheetId),
    [state.sheets, state.selectedSheetId]
  );

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (!files || !files.length) return;

      const file = files[0];

      setState((prev) => ({
        ...prev,
        isLoading: true,
        parseError: null,
      }));

      try {
        const sheets = await parseFileToSheets(file);

        if (!sheets.length) {
          setState((prev) => ({
            ...prev,
            sheets: [],
            selectedSheetId: undefined,
            meta: undefined,
            isLoading: false,
            parseError: "The uploaded file does not contain any data.",
          }));
          return;
        }

        const nextMeta: UploadSourceMeta = {
          sourceType: "file",
          originalName: file.name,
          uploadedAt: new Date().toISOString(),
        };

        setState({
          sheets,
          selectedSheetId: sheets[0]?.id,
          selectedSheetIds: sheets.map((sheet) => sheet.id),
          meta: nextMeta,
          parseError: null,
          isLoading: false,
        });

        if (onDatasetReady) {
          onDatasetReady({ sheets, meta: nextMeta });
        } else {
          // eslint-disable-next-line no-console
          console.log("Uploaded sheets", { sheets, meta: nextMeta });
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while parsing the file.";

        setState((prev) => ({
          ...prev,
          isLoading: false,
          parseError: message,
        }));
      } finally {
        // Allow re-uploading the same file
        event.target.value = "";
      }
    },
    []
  );

  const handleGoogleImport = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      if (!googleUrl.trim()) return;

      setState((prev) => ({
        ...prev,
        isLoading: true,
        parseError: null,
      }));

      try {
        const sheets = await importGoogleSheet(googleUrl.trim());

        const nextMeta: UploadSourceMeta = {
          sourceType: "google",
          googleUrl: googleUrl.trim(),
          uploadedAt: new Date().toISOString(),
        };

        setState({
          sheets,
          selectedSheetId: sheets[0]?.id,
          selectedSheetIds: sheets.map((sheet) => sheet.id),
          meta: nextMeta,
          parseError: null,
          isLoading: false,
        });

        if (onDatasetReady) {
          onDatasetReady({ sheets, meta: nextMeta });
        } else {
          // eslint-disable-next-line no-console
          console.log("Imported Google Sheet", { sheets, meta: nextMeta });
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while importing the Google Sheet.";

        setState((prev) => ({
          ...prev,
          isLoading: false,
          parseError: message,
        }));
      }
    },
    [googleUrl]
  );

  const handleToggleSheetSelection = useCallback((sheetId: string) => {
    setState((prev) => {
      const isAlreadySelected = prev.selectedSheetIds.includes(sheetId);
      const nextSelectedIds = isAlreadySelected
        ? prev.selectedSheetIds.filter((id) => id !== sheetId)
        : [...prev.selectedSheetIds, sheetId];

      return {
        ...prev,
        selectedSheetId: nextSelectedIds.length
          ? nextSelectedIds[nextSelectedIds.length - 1]
          : undefined,
        selectedSheetIds: nextSelectedIds,
      };
    });
  }, []);

  const handleSelectAllSheets = useCallback(() => {
    setState((prev) => {
      if (!prev.sheets.length) return prev;

      const allIds = prev.sheets.map((sheet) => sheet.id);

      const allSelected =
        prev.selectedSheetIds.length === allIds.length &&
        allIds.every((id) => prev.selectedSheetIds.includes(id));

      const nextSelectedIds = allSelected ? [] : allIds;

      return {
        ...prev,
        selectedSheetId: nextSelectedIds.length ? nextSelectedIds[0] : undefined,
        selectedSheetIds: nextSelectedIds,
      };
    });
  }, []);

  const handleCleanAndAnalyze = useCallback(() => {
    if (!state.sheets.length || !state.selectedSheetIds.length) return;

    const selectedSheets = state.sheets.filter((sheet) =>
      state.selectedSheetIds.includes(sheet.id)
    );

    // Send selected sheets and metadata to the backend API where
    // cleaning.py / analytics_model.py can be invoked.
    setState((prev) => ({
      ...prev,
      isLoading: true,
      parseError: null,
    }));

    fetch("/api/analyze", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sheets: selectedSheets,
        meta: state.meta,
      }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Analysis request failed with status ${response.status}`);
        }
        return response.json();
      })
      .then(() => {
        router.push("/analytics");
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while running analysis.";
        setState((prev) => ({
          ...prev,
          isLoading: false,
          parseError: message,
        }));
      });
  }, [router, state.meta, state.selectedSheetIds, state.sheets]);

  return (
    <div className="flex h-full flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">
          Upload data
        </h1>
        <p className="mt-2 text-sm text-gray-600">
          Import Excel, CSV, or Google Sheets data to explore and normalize your
          OPMM models.
        </p>
      </header>

      <div className="grid h-[calc(100vh-10rem)] grid-cols-1 gap-6 lg:grid-cols-[320px,minmax(0,1fr)]">
        <aside className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white/80 p-4 shadow-sm backdrop-blur">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Upload
            </h2>
            <div className="mt-3 space-y-3">
              <label
                htmlFor="file-upload"
                className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center text-xs text-gray-500 transition hover:border-indigo-400 hover:bg-indigo-50"
              >
                <span className="mb-1 font-medium text-gray-700">
                  Excel or CSV
                </span>
                <span className="mb-2">
                  Drag a file here or{" "}
                  <span className="font-semibold text-indigo-600">
                    browse
                  </span>
                </span>
                <span className="text-[11px] text-gray-400">
                  .xlsx, .xls, .csv up to ~10MB
                </span>
                <input
                  id="file-upload"
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>


              <div className="rounded-lg border border-gray-200 bg-white px-3 py-3">
                <form onSubmit={handleGoogleImport} className="space-y-2">
                  <label
                    htmlFor="google-url"
                    className="block text-xs font-medium text-gray-700"
                  >
                    Google Sheets URL
                  </label>
                  <input
                    id="google-url"
                    type="url"
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    value={googleUrl}
                    onChange={(event) => setGoogleUrl(event.target.value)}
                    className="w-full rounded-md border border-gray-300 px-2 py-1.5 text-xs text-gray-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
                    disabled={state.isLoading}
                  >
                    {state.isLoading ? "Importing..." : "Import from Google"}
                  </button>
                </form>
              </div>
            </div>
          </div>

          <div className="mt-2 flex-1 overflow-hidden">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
              Sheets
            </h2>
            <div className="mb-2 flex items-center justify-between text-[11px] text-gray-500">
              <button
                type="button"
                onClick={handleSelectAllSheets}
                className="inline-flex items-center rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-gray-700 shadow-sm transition hover:border-indigo-400 hover:text-indigo-700"
                disabled={!state.sheets.length}
              >
                {state.selectedSheetIds.length &&
                state.selectedSheetIds.length === state.sheets.length
                  ? "Clear selection"
                  : "Select all sheets"}
              </button>
              <span>
                {state.selectedSheetIds.length
                  ? `${state.selectedSheetIds.length} sheet${
                      state.selectedSheetIds.length === 1 ? "" : "s"
                    } selected`
                  : "No sheets selected"}
              </span>
            </div>
            <div className="h-full overflow-y-auto rounded-lg border border-gray-100 bg-white">
              {state.sheets.length === 0 ? (
                <div className="flex h-32 items-center justify-center px-4 text-center text-xs text-gray-400">
                  No sheets loaded yet. Upload a file or import a Google Sheet
                  to see available tabs.
                </div>
              ) : (
                <ul className="divide-y divide-gray-100 text-xs">
                  {state.sheets.map((sheet) => {
                    const isPreviewed = sheet.id === state.selectedSheetId;
                    const isChecked = state.selectedSheetIds.includes(sheet.id);
                    return (
                      <li key={sheet.id}>
                        <button
                          type="button"
                          onClick={() => handleToggleSheetSelection(sheet.id)}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left transition ${
                            isPreviewed
                              ? "bg-indigo-50 text-indigo-700"
                              : "hover:bg-gray-50"
                          }`}
                        >
                          <div className="mr-2 flex items-start gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              readOnly
                              className="mt-0.5 h-3 w-3 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            <div className="truncate text-[13px] font-medium">
                              {sheet.name || "Untitled sheet"}
                            </div>
                            <div className="mt-0.5 text-[11px] text-gray-500">
                              {formatRowCount(sheet.rows)}
                            </div>
                          </div>
                          <span className="ml-2 inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[10px] font-medium text-gray-600">
                            {formatSourceLabel(sheet.source)}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </aside>

        <main className="flex flex-col rounded-xl border border-gray-200 bg-white/80 p-4 shadow-sm backdrop-blur">
          {state.parseError && (
            <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {state.parseError}
            </div>
          )}

          {!selectedSheet ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              <div className="mb-3 text-sm font-medium text-gray-800">
                No data loaded yet
              </div>
              <p className="max-w-sm text-xs text-gray-500">
                Upload an Excel or CSV file, or import a public Google Sheet.
                We&apos;ll show all available sheets and a preview of your data
                here.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-gray-900">
                    {selectedSheet.name || "Untitled sheet"}
                  </h2>
                  <p className="mt-0.5 text-xs text-gray-500">
                    {formatRowCount(selectedSheet.rows)} ·{" "}
                    {selectedSheet.columns.length.toLocaleString()} columns ·{" "}
                    {formatSourceLabel(selectedSheet.source)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleCleanAndAnalyze}
                    disabled={!state.selectedSheetIds.length}
                    className="inline-flex items-center rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-indigo-300"
                  >
                    Clean &amp; analyze selected sheets
                  </button>
                  {state.meta && (
                    <div className="text-right text-[11px] text-gray-400">
                      <div>
                        Source:{" "}
                        {state.meta.sourceType === "file"
                          ? state.meta.originalName ?? "File upload"
                          : "Google Sheets"}
                      </div>
                      <div>
                        Uploaded at{" "}
                        {new Date(state.meta.uploadedAt).toLocaleTimeString()}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="relative flex-1 overflow-hidden rounded-lg border border-gray-100 bg-white">
                <div className="absolute inset-x-0 top-0 z-10 border-b border-gray-100 bg-gray-50/80 px-3 py-1.5 text-[11px] text-gray-500 backdrop-blur">
                  Showing up to {MAX_PREVIEW_ROWS.toLocaleString()} rows for
                  preview. Full dataset is available in memory for processing.
                </div>
                <div className="h-full overflow-auto pt-7">
                  <table className="min-w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-white shadow-sm">
                      <tr>
                        {selectedSheet.columns.map((column, index) => (
                          <th
                            key={column + index}
                            className="border-b border-gray-200 bg-gray-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-gray-600"
                          >
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedSheet.rows
                        .slice(1, MAX_PREVIEW_ROWS + 1)
                        .map((row, rowIndex) => (
                          <tr
                            key={rowIndex}
                            className={
                              rowIndex % 2 === 0 ? "bg-white" : "bg-gray-50/40"
                            }
                          >
                            {row.map((cell, cellIndex) => (
                              <td
                                key={cellIndex}
                                className="whitespace-nowrap border-b border-gray-100 px-3 py-1.5 text-[11px] text-gray-800"
                              >
                                {cell === null || cell === undefined
                                  ? ""
                                  : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

