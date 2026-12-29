/**
 * User risk: 跨零点(UTC 与北京时间不同日)时查错日期区间、上一周期为 0 时出现「+∞%」、
 * 今天的柱没标未完成、热力格行列错位。
 */
import { describe, expect, it } from "vitest";

import type { UsageHeatCell } from "./types";
import {
  USAGE_URL_STATE,
  activeDaysOf,
  clampUsagePeriod,
  dailyPoints,
  heatCells,
  heatLookup,
  heatPeak,
  hourText,
  incompleteFrom,
  isEmptyUsage,
  kpiDelta,
  pageText,
  reportDay,
  usagePeriodRange,
  usageRange,
  usageRangeEnding,
} from "./usage-model";
import { mergeUrlState, parseUrlState } from "../url/url-state";

describe("统计区间(报表时区 Asia/Shanghai)", () => {
  it("UTC 16:00 之后已是北京时间次日:区间截至次日", () => {
    const now = new Date("2026-11-30T17:00:00Z");
    expect(reportDay(now)).toBe("2026-12-01");
    expect(usageRange(30, now)).toEqual({ from: "2026-11-02", to: "2026-12-01" });
  });

  it("UTC 15:59 仍是北京时间当天", () => {
    expect(usageRange(7, new Date("2026-11-30T15:59:00Z"))).toEqual({ from: "2026-11-24", to: "2026-11-30" });
  });

  it("近 N 天含今天,跨年正确", () => {
    expect(usageRangeEnding(90, "2026-01-15")).toEqual({ from: "2025-10-18", to: "2026-01-15" });
    expect(usageRangeEnding(1, "2026-03-01")).toEqual({ from: "2026-03-01", to: "2026-03-01" });
  });

  it("地址栏:缺省 30 天,非法值回落缺省", () => {
    expect(parseUrlState("", USAGE_URL_STATE).days).toBe("30");
    expect(parseUrlState("?days=7", USAGE_URL_STATE).days).toBe("7");
    expect(parseUrlState("?days=365", USAGE_URL_STATE).days).toBe("30");
  });
});

describe("自定义周期", () => {
  const TODAY = "2026-12-01";
  const range = (from: string, to: string) => ({ granularity: "range" as const, from, to });

  it("地址栏:?period= 读成月 / 周 / 区间;年、季、脏值是 null;缺省不写,选了写回同一个串", () => {
    expect(parseUrlState("?period=2026-10", USAGE_URL_STATE).period).toEqual({ granularity: "month", from: "2026-10-01", to: "2026-10-31" });
    expect(parseUrlState("?period=2026-W42", USAGE_URL_STATE).period).toEqual({ granularity: "week", from: "2026-10-12", to: "2026-10-18" });
    expect(parseUrlState("?period=2026-10-01~2026-10-31", USAGE_URL_STATE).period).toEqual(range("2026-10-01", "2026-10-31"));
    for (const raw of ["", "?period=2026", "?period=2026-Q3", "?period=abc", "?period=2026-10-31~2026-10-01"]) {
      expect(parseUrlState(raw, USAGE_URL_STATE).period).toBeNull();
    }
  });

  it("写回地址栏:没选周期时不写 period;选了写成同一个串,别的参数原样保留", () => {
    const month = { granularity: "month" as const, from: "2026-10-01", to: "2026-10-31" };
    expect(mergeUrlState("", { days: "30", period: null }, USAGE_URL_STATE)).toBe("");
    expect(mergeUrlState("?tab=usage", { days: "30", period: month }, USAGE_URL_STATE)).toBe("tab=usage&period=2026-10");
    expect(mergeUrlState("?days=7", { days: "7", period: range("2026-10-01", "2026-10-31") }, USAGE_URL_STATE)).toBe("days=7&period=2026-10-01%7E2026-10-31");
    expect(mergeUrlState("?period=2026-10", { days: "30", period: null }, USAGE_URL_STATE)).toBe("");
  });

  it("首日晚于今天:没有周期;末日晚于今天的区间收到今天;月 / 周保持原样", () => {
    expect(clampUsagePeriod(null, TODAY)).toBeNull();
    expect(clampUsagePeriod(range("2026-12-02", "2026-12-10"), TODAY)).toBeNull();
    expect(clampUsagePeriod(range("2026-11-20", "2026-12-31"), TODAY)).toEqual(range("2026-11-20", TODAY));
    const month = { granularity: "month" as const, from: "2026-12-01", to: "2026-12-31" };
    expect(clampUsagePeriod(month, TODAY)).toBe(month);
  });

  it("超过 366 天:保留末日,首日往后挪,粒度变区间;恰好 366 天不动", () => {
    expect(clampUsagePeriod(range("2025-01-01", TODAY), TODAY)).toEqual(range("2025-12-01", TODAY));
    const exact = range("2025-12-01", TODAY);
    expect(clampUsagePeriod(exact, TODAY)).toBe(exact);
  });

  it("查询区间:末日不晚于今天(当月没过完查到今天)", () => {
    expect(usagePeriodRange({ granularity: "month", from: "2026-12-01", to: "2026-12-31" }, TODAY)).toEqual({ from: "2026-12-01", to: TODAY });
    expect(usagePeriodRange(range("2026-10-01", "2026-10-31"), TODAY)).toEqual({ from: "2026-10-01", to: "2026-10-31" });
  });
});

describe("KPI 涨跌", () => {
  it("相对上一周期的比值", () => {
    expect(kpiDelta({ value: 42, prev: 40 })).toBeCloseTo(0.05);
    expect(kpiDelta({ value: 30, prev: 40 })).toBeCloseTo(-0.25);
    expect(kpiDelta({ value: 40, prev: 40 })).toBe(0);
  });

  it("上一周期为 0 时没有基数", () => {
    expect(kpiDelta({ value: 12, prev: 0 })).toBeNull();
  });
});

describe("未完成期", () => {
  it("区间末日 = 数据时间那天(报表时区)才标", () => {
    expect(incompleteFrom({ to: "2026-12-01" }, "2026-12-01T10:30:00+08:00")).toBe("2026-12-01");
    expect(incompleteFrom({ to: "2026-12-01" }, "2026-11-30T17:30:00Z")).toBe("2026-12-01");
    expect(incompleteFrom({ to: "2026-11-30" }, "2026-12-01T00:10:00+08:00")).toBeUndefined();
    expect(incompleteFrom({ to: "2026-12-01" }, null)).toBeUndefined();
    expect(incompleteFrom({ to: "2026-12-01" }, "not a date")).toBeUndefined();
  });
});

describe("图表数据", () => {
  const daily = [
    { day: "2026-11-30", people: 3, pageViews: 40, visibleSeconds: 5400 },
    { day: "2026-12-01", people: 0, pageViews: 0, visibleSeconds: 0 },
  ];

  it("每日柱:使用时长换小时", () => {
    expect(dailyPoints(daily, "people")).toEqual([
      { label: "2026-11-30", value: 3 },
      { label: "2026-12-01", value: 0 },
    ]);
    expect(dailyPoints(daily, "visibleSeconds")[0]).toEqual({ label: "2026-11-30", value: 1.5 });
    expect(activeDaysOf(daily)).toBe(1);
  });

  it("热力格:周一为第 0 行,小时为列;越界格丢弃", () => {
    const cells: UsageHeatCell[] = [
      { weekday: 1, hour: 9, pageViews: 30, visibleSeconds: 5400, people: 6 },
      { weekday: 7, hour: 23, pageViews: 1, visibleSeconds: 60, people: 1 },
      { weekday: 8, hour: 0, pageViews: 1, visibleSeconds: 60, people: 1 },
    ];
    expect(heatCells(cells)).toEqual([
      { row: 0, col: 9, value: 5400 },
      { row: 6, col: 23, value: 60 },
    ]);
    expect(heatLookup(cells)(0, 9)?.people).toBe(6);
    expect(heatPeak(cells)?.hour).toBe(9);
    expect(heatPeak([{ weekday: 1, hour: 0, pageViews: 0, visibleSeconds: 0, people: 0 }])).toBeNull();
    expect(hourText(9)).toBe("09:00");
  });
});

describe("页面名与空区间", () => {
  it("有名字时名字在上、路径在下;没有名字只写路径", () => {
    const label = (path: string) => (path === "/app/contracts/[id]" ? "合同详情" : null);
    expect(pageText("/app/contracts/[id]", label)).toEqual({ primary: "合同详情", secondary: "/app/contracts/[id]" });
    expect(pageText("/app/other", label)).toEqual({ primary: "/app/other", secondary: null });
    expect(pageText("/app/other")).toEqual({ primary: "/app/other", secondary: null });
  });

  it("没有访问也没有人员 = 空", () => {
    expect(isEmptyUsage({ kpis: { pageViews: { value: 0, prev: 10 } }, people: [] })).toBe(true);
    expect(isEmptyUsage({ kpis: { pageViews: { value: 3, prev: 0 } }, people: [{}] })).toBe(false);
  });
});
