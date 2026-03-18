import * as XLSX from "xlsx";

export type SheetSource = "excel" | "csv" | "google";

export interface UploadedSheet {
  id: string;
  name: string;
  rows: (string | number | boolean | null)[][];
  columns: string[];
  source: SheetSource;
}

const arrayBufferFromFile = (file: File): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });

const normalizeSheet = (
  sheet: XLSX.WorkSheet,
  name: string,
  source: SheetSource
): UploadedSheet => {
  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1:A1");
  const rows: (string | number | boolean | null)[][] = [];

  for (let r = range.s.r; r <= range.e.r; r += 1) {
    const row: (string | number | boolean | null)[] = [];
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const cellAddress = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[cellAddress];
      row.push(cell ? (cell.v as string | number | boolean | null) : null);
    }
    rows.push(row);
  }

  const headerRow = rows[0] ?? [];
  const columns = headerRow.map((value, index) => {
    if (value === null || value === undefined || value === "") {
      return `Column ${index + 1}`;
    }
    return String(value);
  });

  return {
    id: `${source}-${name}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    rows,
    columns,
    source,
  };
};

export const parseFileToSheets = async (file: File): Promise<UploadedSheet[]> => {
  const buffer = await arrayBufferFromFile(file);
  const workbook = XLSX.read(buffer, { type: "array" });

  if (!workbook.SheetNames.length) {
    return [];
  }

  // If the file is a CSV, SheetJS still represents it as a workbook with a single sheet.
  const source: SheetSource = file.name.toLowerCase().endsWith(".csv")
    ? "csv"
    : "excel";

  return workbook.SheetNames.map((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    return normalizeSheet(sheet, sheetName, source);
  });
};

export const parseCsvTextToSheets = (
  text: string,
  name: string,
  source: Exclude<SheetSource, "excel">
): UploadedSheet[] => {
  const workbook = XLSX.read(text, { type: "string" });
  if (!workbook.SheetNames.length) {
    return [];
  }

  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const normalized = normalizeSheet(sheet, name, source);

  return [normalized];
};

