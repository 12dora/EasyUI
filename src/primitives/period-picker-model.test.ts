/**
 * 用户风险:期间筛选写进 URL、后端按日期区间查。季 / 周的首尾日、跨年 ISO 周、脏链接、换粒度落点任何一处偏差,
 * 报表就统计错了一段时间且不报错。
 */
import { describe, expect, it } from "vitest";

import { formatPeriodToken, parsePeriodToken, periodOf, periodStartsAfter, switchPeriodGranularity, type PeriodValue } from "./period-picker-model";

describe("periodOf", () => {
  it("年 / 季 / 月 / 周 / 区间的闭区间首尾日", () => {
    expect(periodOf("year", "2026-10-15")).toEqual({ granularity: "year", from: "2026-01-01", to: "2026-12-31" });
    expect(periodOf("quarter", "2026-08-15")).toEqual({ granularity: "quarter", from: "2026-07-01", to: "2026-09-30" });
    expect(periodOf("month", "2028-02-10")).toEqual({ granularity: "month", from: "2028-02-01", to: "2028-02-29" });
    expect(periodOf("week", "2026-10-15")).toEqual({ granularity: "week", from: "2026-10-12", to: "2026-10-18" });
    expect(periodOf("range", "2026-10-15")).toEqual({ granularity: "range", from: "2026-10-15", to: "2026-10-15" });
  });

  it("跨年的 ISO 周按周一所在归属;无效日期抛错", () => {
    expect(periodOf("week", "2027-01-01")).toEqual({ granularity: "week", from: "2026-12-28", to: "2027-01-03" });
    expect(() => periodOf("month", "2026-02-30")).toThrow();
  });
});

describe("URL 串", () => {
  const cases: Array<[string, PeriodValue]> = [
    ["2026", { granularity: "year", from: "2026-01-01", to: "2026-12-31" }],
    ["2026-Q4", { granularity: "quarter", from: "2026-10-01", to: "2026-12-31" }],
    ["2026-10", { granularity: "month", from: "2026-10-01", to: "2026-10-31" }],
    ["2026-W53", { granularity: "week", from: "2026-12-28", to: "2027-01-03" }],
    ["2027-W01", { granularity: "week", from: "2027-01-04", to: "2027-01-10" }],
    ["2025-W01", { granularity: "week", from: "2024-12-30", to: "2025-01-05" }],
    ["2026-10-01~2026-10-20", { granularity: "range", from: "2026-10-01", to: "2026-10-20" }],
  ];

  it.each(cases)("%s 往返一致", (token, value) => {
    expect(parsePeriodToken(token)).toEqual(value);
    expect(formatPeriodToken(value)).toBe(token);
  });

  it("脏串、不存在的周 / 日期、倒置区间、不在允许粒度里的一律 null", () => {
    for (const token of ["", null, undefined, "2026-Q5", "2026-13", "2025-W53", "2026-W00", "2026-02-30~2026-03-01", "2026-10-20~2026-10-01", "last-month"]) {
      expect(parsePeriodToken(token)).toBeNull();
    }
    expect(parsePeriodToken("2026-10-01~2026-10-20", ["month", "week"])).toBeNull();
    expect(parsePeriodToken("2026-10", ["month"])?.granularity).toBe("month");
  });

  it("1000 年之前的年份一律 null(Date.UTC 会把 0–99 年映射到 1900 年代)", () => {
    for (const token of ["0050", "0050-Q1", "0999-12", "0050-01-01~0050-12-31", "0999-W10"]) {
      expect(parsePeriodToken(token)).toBeNull();
    }
    expect(parsePeriodToken("1000")).toEqual({ granularity: "year", from: "1000-01-01", to: "1000-12-31" });
  });

  it("2024-12-30 属于 2025-W01:按日取周与 URL 串往返一致", () => {
    const week = periodOf("week", "2024-12-30");
    expect(formatPeriodToken(week)).toBe("2025-W01");
    expect(parsePeriodToken(formatPeriodToken(week))).toEqual(week);
  });
});

describe("可选上限与换粒度", () => {
  it("按首日比:当月 / 当周没过完照样可选,下个月不可选", () => {
    expect(periodStartsAfter("month", "2026-11-30", "2026-11-02")).toBe(false);
    expect(periodStartsAfter("month", "2026-12-01", "2026-11-02")).toBe(true);
    expect(periodStartsAfter("week", "2026-11-08", "2026-11-02")).toBe(false);
    expect(periodStartsAfter("week", "2026-11-09", "2026-11-02")).toBe(true);
  });

  it("换粒度取原期间里不晚于今天的最后一天:今年 → 当月,去年 → 12 月,区间沿用首尾", () => {
    const year = periodOf("year", "2026-01-01");
    expect(switchPeriodGranularity(year, "month", "2026-11-02")).toEqual(periodOf("month", "2026-11-02"));
    expect(switchPeriodGranularity(periodOf("year", "2025-05-01"), "quarter", "2026-11-02")).toEqual(periodOf("quarter", "2025-12-31"));
    expect(switchPeriodGranularity(periodOf("month", "2026-10-01"), "week", "2026-11-02")).toEqual(periodOf("week", "2026-10-31"));
    expect(switchPeriodGranularity(year, "range", "2026-11-02")).toEqual({ granularity: "range", from: "2026-01-01", to: "2026-12-31" });
    // 整段都在上限之后(脏链接):落在首日,不凭空跳回上限
    expect(switchPeriodGranularity(periodOf("year", "2027-01-01"), "month", "2026-11-02")).toEqual(periodOf("month", "2027-01-01"));
  });

  it("换到「周」不越出原来的年:12-31 属于下一年第 1 周时退到本年最后一周,01-01 属于上一年时进到本年第 1 周", () => {
    const toWeek = (value: PeriodValue) => formatPeriodToken(switchPeriodGranularity(value, "week", "2026-11-02"));
    expect(toWeek(periodOf("year", "2025-01-01"))).toBe("2025-W52");
    expect(toWeek(periodOf("quarter", "2025-10-01"))).toBe("2025-W52");
    expect(toWeek(periodOf("month", "2025-12-01"))).toBe("2025-W52");
    expect(toWeek(periodOf("year", "2024-01-01"))).toBe("2024-W52");
    // 2026 年有第 53 周(12-28 起):12-31 本来就在本年
    expect(formatPeriodToken(switchPeriodGranularity(periodOf("year", "2026-01-01"), "week", "2026-12-31"))).toBe("2026-W53");
    // 没有可选上限:未来的年锚在首日,01-01 属于上一年的周时照常进到本年第 1 周(未来的周本来就可选)
    expect(toWeek(periodOf("year", "2027-01-01"))).toBe("2027-W01");
    expect(toWeek(periodOf("year", "2028-01-01"))).toBe("2028-W01");
  });

  it("2027-01-02 with max:本年第 1 周晚于上限才开始时留在锚点日所在的周,不选出不可选的周", () => {
    const year2027 = periodOf("year", "2027-01-02");
    const week = switchPeriodGranularity(year2027, "week", "2027-01-02", "2027-01-02");
    expect(formatPeriodToken(week)).toBe("2026-W53");
    expect(periodStartsAfter("week", week.from, "2027-01-02")).toBe(false);
    // 上限到了本年第 1 周的周一:照常进到 2027-W01
    expect(formatPeriodToken(switchPeriodGranularity(year2027, "week", "2027-01-04", "2027-01-04"))).toBe("2027-W01");
  });

  it("跨 ISO 周年来回切换:2027-W01 → 月 → 周回到 2027 年", () => {
    const week = parsePeriodToken("2027-W01")!;
    const month = switchPeriodGranularity(week, "month", "2027-03-01");
    expect(formatPeriodToken(month)).toBe("2027-01");
    expect(formatPeriodToken(switchPeriodGranularity(month, "week", "2027-03-01"))).toBe("2027-W04");
    // 2026-W01(2025-12-29 起)换到年 / 月:按末日落在 2026 年
    expect(formatPeriodToken(switchPeriodGranularity(parsePeriodToken("2026-W01")!, "year", "2026-11-02"))).toBe("2026");
  });
});
