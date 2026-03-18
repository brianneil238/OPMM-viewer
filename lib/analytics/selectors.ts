import type { KpiRecord, KpiRecordWithStatus, KpiStatus } from "@/types/kpi";
import { classifyKpis } from "@/lib/kpiCalculations";
import type {
  AnalyticsTableRow,
  DepartmentComparisonDatum,
  FilterState,
  IndicatorPerformance,
  IndicatorPerformanceWithStatus,
  MetUnmetByQuarterDatum,
  PerformanceTrendDatum,
  Quarter,
  SummaryCardsModel,
} from "./types";

const QUARTERS: Quarter[] = ["Q1", "Q2", "Q3", "Q4"];

function toNumberYear(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeQuarter(value: unknown): Quarter | null {
  if (typeof value === "string") {
    const v = value.trim().toUpperCase();
    if (v === "Q1" || v === "Q2" || v === "Q3" || v === "Q4") return v;
    if (v === "1") return "Q1";
    if (v === "2") return "Q2";
    if (v === "3") return "Q3";
    if (v === "4") return "Q4";
  }
  if (typeof value === "number") {
    if (value === 1) return "Q1";
    if (value === 2) return "Q2";
    if (value === 3) return "Q3";
    if (value === 4) return "Q4";
  }
  return null;
}

function keyForPeriod(year: number, quarter: Quarter): number {
  const qIndex = QUARTERS.indexOf(quarter);
  return year * 10 + (qIndex + 1);
}

function rate(met: number, total: number): number {
  return total === 0 ? 0 : (met / total) * 100;
}

export function applyFilters<T extends { year: number; quarter: Quarter; department: string; status: KpiStatus }>(
  rows: T[],
  filters: FilterState
): T[] {
  return rows.filter((row) => {
    if (filters.year !== "All" && row.year !== filters.year) return false;
    if (filters.quarter !== "All" && row.quarter !== filters.quarter) return false;
    if (filters.department !== "All" && row.department !== filters.department) return false;
    if (filters.status !== "All" && row.status !== filters.status) return false;
    return true;
  });
}

/**
 * Converts indicator-performance rows into KPI records so we can reuse existing
 * status classification and delta computation logic.
 */
export function toKpiRecords(
  rows: IndicatorPerformance[]
): (KpiRecord & { year: number; quarter: Quarter; department: string })[] {
  return rows.map((row) => ({
    id: row.id,
    label: row.label,
    targetValue: row.targetValue,
    actualValue: row.actualValue,
    direction: row.direction,
    category: row.department,
    groupingKey: `${row.year}-${row.quarter}`,
    meta: row.meta,
    year: row.year,
    quarter: row.quarter,
    department: row.department,
  }));
}

export function withStatus(
  rows: IndicatorPerformance[]
): { rows: IndicatorPerformanceWithStatus[]; skippedCount: number } {
  const kpis = toKpiRecords(rows);
  const { classified, skippedCount } = classifyKpis(kpis);

  const enriched = classified.map((kpi: KpiRecordWithStatus & { year: number; quarter: Quarter; department: string }) => ({
    id: kpi.id,
    label: kpi.label,
    year: kpi.year,
    quarter: kpi.quarter,
    department: kpi.department,
    targetValue: kpi.targetValue,
    actualValue: kpi.actualValue,
    direction: kpi.direction,
    meta: kpi.meta,
    status: kpi.status,
    delta: kpi.delta,
  }));

  return { rows: enriched, skippedCount };
}

export function computeSummaryCards(
  rows: IndicatorPerformanceWithStatus[]
): SummaryCardsModel {
  let met = 0;
  let unmet = 0;
  for (const row of rows) {
    if (row.status === "Met") met += 1;
    else unmet += 1;
  }
  const totalIndicators = rows.length;
  return {
    totalIndicators,
    met,
    unmet,
    performanceRate: rate(met, totalIndicators),
  };
}

export function groupMetUnmetByQuarter(
  rows: IndicatorPerformanceWithStatus[],
  filters: FilterState
): MetUnmetByQuarterDatum[] {
  const filtered = applyFilters(rows, { ...filters, quarter: "All" });

  const byQuarter = new Map<Quarter, { met: number; unmet: number }>();
  for (const q of QUARTERS) byQuarter.set(q, { met: 0, unmet: 0 });

  for (const row of filtered) {
    const bucket = byQuarter.get(row.quarter);
    if (!bucket) continue;
    if (row.status === "Met") bucket.met += 1;
    else bucket.unmet += 1;
  }

  return QUARTERS.map((quarter) => {
    const b = byQuarter.get(quarter) ?? { met: 0, unmet: 0 };
    const total = b.met + b.unmet;
    return {
      quarter,
      met: b.met,
      unmet: b.unmet,
      total,
      performanceRate: rate(b.met, total),
    };
  });
}

export function buildPerformanceTrend(
  rows: IndicatorPerformanceWithStatus[],
  filters: FilterState
): PerformanceTrendDatum[] {
  const filtered = applyFilters(rows, { ...filters, quarter: "All" });

  const byPeriod = new Map<string, { year: number; quarter: Quarter; met: number; total: number }>();
  for (const row of filtered) {
    const k = `${row.year}-${row.quarter}`;
    const existing = byPeriod.get(k);
    if (existing) {
      existing.total += 1;
      if (row.status === "Met") existing.met += 1;
    } else {
      byPeriod.set(k, {
        year: row.year,
        quarter: row.quarter,
        met: row.status === "Met" ? 1 : 0,
        total: 1,
      });
    }
  }

  const series = Array.from(byPeriod.values())
    .sort((a, b) => keyForPeriod(a.year, a.quarter) - keyForPeriod(b.year, b.quarter))
    .map((p) => ({
      label: `${p.quarter} ${p.year}`,
      quarter: p.quarter,
      year: p.year,
      performanceRate: rate(p.met, p.total),
      met: p.met,
      total: p.total,
    }));

  return series;
}

export function buildDepartmentComparison(
  rows: IndicatorPerformanceWithStatus[],
  filters: FilterState
): DepartmentComparisonDatum[] {
  const filtered = applyFilters(rows, { ...filters, department: "All" });
  const byDept = new Map<string, { met: number; unmet: number }>();

  for (const row of filtered) {
    const dept = row.department || "Unspecified";
    const existing = byDept.get(dept);
    if (existing) {
      if (row.status === "Met") existing.met += 1;
      else existing.unmet += 1;
    } else {
      byDept.set(dept, {
        met: row.status === "Met" ? 1 : 0,
        unmet: row.status === "Unmet" ? 1 : 0,
      });
    }
  }

  const result = Array.from(byDept.entries()).map(([department, b]) => {
    const total = b.met + b.unmet;
    return {
      department,
      met: b.met,
      unmet: b.unmet,
      total,
      performanceRate: rate(b.met, total),
    };
  });

  result.sort((a, b) => b.performanceRate - a.performanceRate);
  return result;
}

export function buildAnalyticsTableRows(
  rows: IndicatorPerformanceWithStatus[],
  filters: FilterState
): AnalyticsTableRow[] {
  const filtered = applyFilters(rows, filters);
  return filtered
    .slice()
    .sort((a, b) => {
      const period = keyForPeriod(b.year, b.quarter) - keyForPeriod(a.year, a.quarter);
      if (period !== 0) return period;
      const dept = a.department.localeCompare(b.department);
      if (dept !== 0) return dept;
      return a.label.localeCompare(b.label);
    })
    .map((row) => ({
      id: row.id,
      indicator: row.label,
      department: row.department,
      year: row.year,
      quarter: row.quarter,
      target: row.targetValue,
      actual: row.actualValue,
      delta: row.delta,
      status: row.status,
    }));
}

export function inferAvailableYears(rows: IndicatorPerformance[]): number[] {
  const years = new Set<number>();
  for (const r of rows) years.add(r.year);
  return Array.from(years).sort((a, b) => b - a);
}

export function inferAvailableDepartments(rows: IndicatorPerformance[]): string[] {
  const depts = new Set<string>();
  for (const r of rows) depts.add(r.department || "Unspecified");
  return Array.from(depts).sort((a, b) => a.localeCompare(b));
}

export function safeYearFromUnknown(value: unknown, fallback: number): number {
  return toNumberYear(value) ?? fallback;
}

export function safeQuarterFromUnknown(value: unknown, fallback: Quarter): Quarter {
  return normalizeQuarter(value) ?? fallback;
}

