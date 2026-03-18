export type KpiDirection = "higher_is_better" | "lower_is_better";

export type KpiStatus = "Met" | "Unmet";

export interface KpiRecord {
  id: string;
  label: string;
  targetValue: number;
  actualValue: number;
  direction?: KpiDirection;
  /**
   * Optional category for grouping in charts (e.g., department, region).
   */
  category?: string;
  /**
   * Optional generic grouping key (e.g., time period, scenario).
   */
  groupingKey?: string;
  /**
   * Container for any extra KPI-specific metadata needed by the viewer.
   */
  meta?: Record<string, unknown>;
}

export interface KpiRecordWithStatus extends KpiRecord {
  status: KpiStatus;
  /**
   * Signed difference between actual and target, normalized for direction.
   * For higher_is_better:  actual - target
   * For lower_is_better:   target - actual
   */
  delta: number;
}

export interface KpiSummary {
  totalMet: number;
  totalUnmet: number;
  totalCount: number;
  percentMet: number;
  percentUnmet: number;
  /**
   * Number of records skipped because of invalid or missing values.
   */
  skippedCount: number;
}

export interface KpiGroupSummary extends KpiSummary {
  group: string;
}

