import {
  KpiDirection,
  KpiGroupSummary,
  KpiRecord,
  KpiRecordWithStatus,
  KpiStatus,
  KpiSummary,
} from "@/types/kpi";

type GroupingKey = "category" | "groupingKey";

interface DonutSlice {
  label: string;
  value: number;
}

interface BarDatum {
  group: string;
  met: number;
  unmet: number;
}

const DEFAULT_DIRECTION: KpiDirection = "higher_is_better";

function isValidNumeric(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function computeDelta(
  actual: number,
  target: number,
  direction: KpiDirection
): number {
  return direction === "higher_is_better" ? actual - target : target - actual;
}

function inferStatusFromDelta(delta: number): KpiStatus {
  return delta >= 0 ? "Met" : "Unmet";
}

export function classifyKpi(record: KpiRecord): KpiRecordWithStatus | null {
  const { actualValue, targetValue } = record;

  if (!isValidNumeric(actualValue) || !isValidNumeric(targetValue)) {
    return null;
  }

  const direction = record.direction ?? DEFAULT_DIRECTION;
  const delta = computeDelta(actualValue, targetValue, direction);
  const status = inferStatusFromDelta(delta);

  return {
    ...record,
    status,
    delta,
  };
}

export function classifyKpis(
  records: KpiRecord[]
): { classified: KpiRecordWithStatus[]; skippedCount: number } {
  const classified: KpiRecordWithStatus[] = [];
  let skippedCount = 0;

  for (const record of records) {
    const withStatus = classifyKpi(record);
    if (withStatus) {
      classified.push(withStatus);
    } else {
      skippedCount += 1;
    }
  }

  return { classified, skippedCount };
}

export function summarizeKpis(
  records: KpiRecord[] | KpiRecordWithStatus[]
): KpiSummary {
  const { classified, skippedCount } = classifyKpis(
    records as KpiRecord[]
  );

  const totalCount = classified.length;
  let totalMet = 0;
  let totalUnmet = 0;

  for (const record of classified) {
    if (record.status === "Met") {
      totalMet += 1;
    } else {
      totalUnmet += 1;
    }
  }

  const percentMet =
    totalCount === 0 ? 0 : (totalMet / totalCount) * 100;
  const percentUnmet =
    totalCount === 0 ? 0 : (totalUnmet / totalCount) * 100;

  return {
    totalMet,
    totalUnmet,
    totalCount,
    percentMet,
    percentUnmet,
    skippedCount,
  };
}

export function summarizeKpisBy(
  records: KpiRecord[] | KpiRecordWithStatus[],
  key: GroupingKey
): KpiGroupSummary[] {
  const { classified, skippedCount } = classifyKpis(
    records as KpiRecord[]
  );

  const groups = new Map<string, KpiRecordWithStatus[]>();

  for (const record of classified) {
    const groupValue = record[key];
    const groupKey = groupValue ?? "Unspecified";
    const existing = groups.get(groupKey);
    if (existing) {
      existing.push(record);
    } else {
      groups.set(groupKey, [record]);
    }
  }

  const results: KpiGroupSummary[] = [];

  for (const [group, groupRecords] of groups.entries()) {
    let totalMet = 0;
    let totalUnmet = 0;

    for (const record of groupRecords) {
      if (record.status === "Met") {
        totalMet += 1;
      } else {
        totalUnmet += 1;
      }
    }

    const totalCount = groupRecords.length;
    const percentMet =
      totalCount === 0 ? 0 : (totalMet / totalCount) * 100;
    const percentUnmet =
      totalCount === 0 ? 0 : (totalUnmet / totalCount) * 100;

    results.push({
      group,
      totalMet,
      totalUnmet,
      totalCount,
      percentMet,
      percentUnmet,
      skippedCount,
    });
  }

  return results;
}

export function toDonutChartData(summary: KpiSummary): DonutSlice[] {
  return [
    { label: "Met", value: summary.percentMet },
    { label: "Unmet", value: summary.percentUnmet },
  ];
}

export function toBarChartData(
  grouped: KpiGroupSummary[]
): BarDatum[] {
  return grouped.map((group) => ({
    group: group.group,
    met: group.totalMet,
    unmet: group.totalUnmet,
  }));
}

