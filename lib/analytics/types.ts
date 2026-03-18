import type { KpiDirection, KpiStatus } from "@/types/kpi";

export type Quarter = "Q1" | "Q2" | "Q3" | "Q4";

export type FilterStatus = KpiStatus | "All";

export interface FilterState {
  year: number | "All";
  quarter: Quarter | "All";
  department: string | "All";
  status: FilterStatus;
}

export interface IndicatorPerformance {
  id: string;
  label: string;
  department: string;
  year: number;
  quarter: Quarter;
  targetValue: number;
  actualValue: number;
  direction?: KpiDirection;
  meta?: Record<string, unknown>;
}

export interface IndicatorPerformanceWithStatus extends IndicatorPerformance {
  status: KpiStatus;
  delta: number;
}

export interface SummaryCardsModel {
  totalIndicators: number;
  met: number;
  unmet: number;
  performanceRate: number; // 0..100
}

export interface MetUnmetByQuarterDatum {
  quarter: Quarter;
  met: number;
  unmet: number;
  total: number;
  performanceRate: number; // 0..100
}

export interface PerformanceTrendDatum {
  label: string;
  quarter: Quarter;
  year: number;
  performanceRate: number; // 0..100
  met: number;
  total: number;
}

export interface DepartmentComparisonDatum {
  department: string;
  met: number;
  unmet: number;
  total: number;
  performanceRate: number; // 0..100
}

export interface AnalyticsTableRow {
  id: string;
  indicator: string;
  department: string;
  year: number;
  quarter: Quarter;
  target: number;
  actual: number;
  delta: number;
  status: KpiStatus;
}

export const DEFAULT_FILTERS: FilterState = {
  year: "All",
  quarter: "All",
  department: "All",
  status: "All",
};

