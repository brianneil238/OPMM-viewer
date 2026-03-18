import {
  classifyKpi,
  classifyKpis,
  summarizeKpis,
  summarizeKpisBy,
  toBarChartData,
  toDonutChartData,
} from "./kpiCalculations";
import { KpiRecord } from "@/types/kpi";

describe("kpiCalculations", () => {
  const base: Omit<KpiRecord, "id" | "label"> = {
    targetValue: 10,
    actualValue: 10,
  };

  const makeRecord = (
    overrides: Partial<KpiRecord> & Pick<KpiRecord, "id" | "label">
  ): KpiRecord => ({
    targetValue: base.targetValue,
    actualValue: base.actualValue,
    ...overrides,
  });

  it("classifies higher_is_better KPIs correctly", () => {
    const met = classifyKpi(
      makeRecord({
        id: "1",
        label: "Met KPI",
        actualValue: 12,
        targetValue: 10,
        direction: "higher_is_better",
      })
    );
    const unmet = classifyKpi(
      makeRecord({
        id: "2",
        label: "Unmet KPI",
        actualValue: 8,
        targetValue: 10,
        direction: "higher_is_better",
      })
    );

    expect(met).not.toBeNull();
    expect(met?.status).toBe("Met");
    expect(unmet).not.toBeNull();
    expect(unmet?.status).toBe("Unmet");
  });

  it("classifies lower_is_better KPIs correctly", () => {
    const met = classifyKpi(
      makeRecord({
        id: "3",
        label: "Met low KPI",
        actualValue: 8,
        targetValue: 10,
        direction: "lower_is_better",
      })
    );
    const unmet = classifyKpi(
      makeRecord({
        id: "4",
        label: "Unmet low KPI",
        actualValue: 12,
        targetValue: 10,
        direction: "lower_is_better",
      })
    );

    expect(met).not.toBeNull();
    expect(met?.status).toBe("Met");
    expect(unmet).not.toBeNull();
    expect(unmet?.status).toBe("Unmet");
  });

  it("skips records with invalid numeric values", () => {
    const bad: KpiRecord = {
      id: "bad",
      label: "Bad KPI",
      targetValue: NaN,
      actualValue: 5,
    };

    const { classified, skippedCount } = classifyKpis([bad]);
    expect(classified).toHaveLength(0);
    expect(skippedCount).toBe(1);
  });

  it("summarizes mixed Met/Unmet correctly", () => {
    const records: KpiRecord[] = [
      makeRecord({
        id: "1",
        label: "Met 1",
        actualValue: 12,
        targetValue: 10,
      }),
      makeRecord({
        id: "2",
        label: "Met 2",
        actualValue: 11,
        targetValue: 10,
      }),
      makeRecord({
        id: "3",
        label: "Unmet 1",
        actualValue: 8,
        targetValue: 10,
      }),
    ];

    const summary = summarizeKpis(records);
    expect(summary.totalMet).toBe(2);
    expect(summary.totalUnmet).toBe(1);
    expect(summary.totalCount).toBe(3);
    expect(summary.percentMet).toBeCloseTo((2 / 3) * 100);
    expect(summary.percentUnmet).toBeCloseTo((1 / 3) * 100);
  });

  it("handles empty input safely", () => {
    const summary = summarizeKpis([]);
    expect(summary.totalMet).toBe(0);
    expect(summary.totalUnmet).toBe(0);
    expect(summary.totalCount).toBe(0);
    expect(summary.percentMet).toBe(0);
    expect(summary.percentUnmet).toBe(0);
  });

  it("groups by category correctly", () => {
    const records: KpiRecord[] = [
      {
        id: "1",
        label: "Team A met",
        targetValue: 10,
        actualValue: 12,
        category: "Team A",
      },
      {
        id: "2",
        label: "Team A unmet",
        targetValue: 10,
        actualValue: 8,
        category: "Team A",
      },
      {
        id: "3",
        label: "Team B met",
        targetValue: 10,
        actualValue: 11,
        category: "Team B",
      },
    ];

    const grouped = summarizeKpisBy(records, "category");
    const teamA = grouped.find((g) => g.group === "Team A");
    const teamB = grouped.find((g) => g.group === "Team B");

    expect(teamA).toBeDefined();
    expect(teamA?.totalCount).toBe(2);
    expect(teamA?.totalMet).toBe(1);
    expect(teamA?.totalUnmet).toBe(1);

    expect(teamB).toBeDefined();
    expect(teamB?.totalCount).toBe(1);
    expect(teamB?.totalMet).toBe(1);
    expect(teamB?.totalUnmet).toBe(0);
  });

  it("produces donut chart data from summary", () => {
    const summary = summarizeKpis([
      {
        id: "1",
        label: "Met",
        targetValue: 10,
        actualValue: 12,
      },
      {
        id: "2",
        label: "Unmet",
        targetValue: 10,
        actualValue: 8,
      },
    ]);

    const donut = toDonutChartData(summary);
    expect(donut).toHaveLength(2);
    expect(donut[0].label).toBe("Met");
    expect(donut[1].label).toBe("Unmet");
    expect(donut[0].value + donut[1].value).toBeCloseTo(100);
  });

  it("produces bar chart data from grouped summary", () => {
    const grouped = summarizeKpisBy(
      [
        {
          id: "1",
          label: "A met",
          targetValue: 10,
          actualValue: 12,
          category: "A",
        },
        {
          id: "2",
          label: "A unmet",
          targetValue: 10,
          actualValue: 8,
          category: "A",
        },
        {
          id: "3",
          label: "B met",
          targetValue: 10,
          actualValue: 11,
          category: "B",
        },
      ],
      "category"
    );

    const bar = toBarChartData(grouped);
    expect(bar).toHaveLength(grouped.length);
    expect(bar[0]).toHaveProperty("group");
    expect(bar[0]).toHaveProperty("met");
    expect(bar[0]).toHaveProperty("unmet");
  });
}

