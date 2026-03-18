import { parseCsvTextToSheets, UploadedSheet } from "./parsers";

const GOOGLE_SHEETS_ID_REGEX =
  /https?:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/;

export const extractSpreadsheetId = (url: string): string | null => {
  const match = url.match(GOOGLE_SHEETS_ID_REGEX);
  if (match && match[1]) {
    return match[1];
  }
  return null;
};

export const buildExportCsvUrl = (spreadsheetId: string): string =>
  `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv`;

export const importGoogleSheet = async (
  url: string
): Promise<UploadedSheet[]> => {
  const id = extractSpreadsheetId(url);
  if (!id) {
    throw new Error("Unable to parse Google Sheets URL. Please check the link.");
  }

  const exportUrl = buildExportCsvUrl(id);

  const response = await fetch(exportUrl);
  if (!response.ok) {
    throw new Error(
      "Could not fetch Google Sheet. Make sure the sheet is public or shared with anyone who has the link."
    );
  }

  const text = await response.text();

  const name = "Google Sheet";
  const sheets = parseCsvTextToSheets(text, name, "google");

  if (!sheets.length) {
    throw new Error("The Google Sheet appears to be empty.");
  }

  return sheets;
};

