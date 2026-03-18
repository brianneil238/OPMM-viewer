/**
 * Shared types for OPMM data.
 * Extend as needed when integrating upload and data pipelines.
 */

// Placeholder for raw uploaded data
export type RawDataRow = Record<string, unknown>;

// Placeholder for cleaned/normalized records
export interface NormalizedRecord {
  id?: string;
  [key: string]: unknown;
}

// Placeholder for analytics summary
export interface AnalyticsSummary {
  totalRecords?: number;
  [key: string]: unknown;
}
