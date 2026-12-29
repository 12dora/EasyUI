/**
 * 图表坐标轴 / 不完整月份纯函数:刻度文字错了界面不会报错,只会悄悄显示错的数,所以逐条钉住。
 */
import { describe, expect, it } from "vitest";
import {
  AXIS_INTEGER,
  axisMoneyTicks,
  formatAxisInteger,
  formatAxisMoney,
  isPartialMonth,
  shortMonth,
  splitPartialSeries,
} from "./chart-format";
import * as chartTheme from "./chart-theme";

describe("formatAxisMoney · compact", () => {
  it("compacts to 万 without decimals once the value is large", () => {
    expect(formatAxisMoney(1_286_000)).toBe("129万");
    expect(formatAxisMoney(1_200_000)).toBe("120万");
  });

  it("keeps one decimal only for single-digit 万 that do not divide evenly", () => {
    expect(formatAxisMoney(15_000)).toBe("1.5万");
    expect(formatAxisMoney(20_000)).toBe("2万");
    expect(formatAxisMoney(10_000)).toBe("1万");
    expect(formatAxisMoney(120_000_000)).toBe("1.2亿");
    expect(formatAxisMoney(300_000_000)).toBe("3亿");
  });

  it("keeps values below 1万 as grouped integers", () => {
    expect(formatAxisMoney(800)).toBe("800");
    expect(formatAxisMoney(8_600)).toBe("8,600");
    expect(formatAxisMoney(9_999)).toBe("9,999");
    expect(formatAxisMoney(0)).toBe("0");
  });

  it("promotes to the next unit instead of printing 10000万", () => {
    expect(formatAxisMoney(99_996_000)).toBe("1亿");
    expect(formatAxisMoney(95_000_000)).toBe("9,500万");
  });

  it("uses the real minus sign and never prints −0", () => {
    expect(formatAxisMoney(-15_000)).toBe("−1.5万");
    expect(formatAxisMoney(-8_600)).toBe("−8,600");
    expect(formatAxisMoney(-0.3)).toBe("0");
  });

  it("returns an empty string for non-finite input", () => {
    expect(formatAxisMoney(Number.NaN)).toBe("");
    expect(formatAxisMoney(Number.POSITIVE_INFINITY)).toBe("");
  });

  it("uses K / M / B in non-Chinese locales with the same decimal rule", () => {
    expect(formatAxisMoney(2_500_000, { locale: "en" })).toBe("2.5M");
    expect(formatAxisMoney(40_000, { locale: "en" })).toBe("40K");
    expect(formatAxisMoney(1_500, { locale: "en-US" })).toBe("1.5K");
    expect(formatAxisMoney(999, { locale: "en" })).toBe("999");
    expect(formatAxisMoney(999_999, { locale: "en" })).toBe("1M");
    expect(formatAxisMoney(-2_000_000_000, { locale: "en" })).toBe("−2B");
  });

  it("rounds to the display precision before comparing with the smallest unit", () => {
    expect(formatAxisMoney(9_999.6)).toBe("1万");
    expect(formatAxisMoney(9_999.4)).toBe("9,999");
    expect(formatAxisMoney(-9_999.6)).toBe("−1万");
    expect(formatAxisMoney(999.6, { locale: "en" })).toBe("1K");
    expect(formatAxisMoney(999.4, { locale: "en" })).toBe("999");
  });

  it("maxDecimals caps the single decimal", () => {
    expect(formatAxisMoney(15_000, { maxDecimals: 0 })).toBe("2万");
    expect(formatAxisMoney(1_286_000, { maxDecimals: 0 })).toBe("129万");
  });
});

describe("formatAxisMoney · wan", () => {
  it("always divides by 10000 and trims trailing zeros", () => {
    expect(formatAxisMoney(2_500, { mode: "wan" })).toBe("0.25万");
    expect(formatAxisMoney(5_000, { mode: "wan" })).toBe("0.5万");
    expect(formatAxisMoney(10_000, { mode: "wan" })).toBe("1万");
    expect(formatAxisMoney(15_000, { mode: "wan" })).toBe("1.5万");
    expect(formatAxisMoney(123_456_789, { mode: "wan" })).toBe("12,345.68万");
  });

  it("renders zero and sub-resolution values as plain 0", () => {
    expect(formatAxisMoney(0, { mode: "wan" })).toBe("0");
    expect(formatAxisMoney(10, { mode: "wan" })).toBe("0");
    expect(formatAxisMoney(-10, { mode: "wan" })).toBe("0");
  });

  it("honours maxDecimals and negatives", () => {
    expect(formatAxisMoney(1_234, { mode: "wan", maxDecimals: 1 })).toBe("0.1万");
    expect(formatAxisMoney(-2_500, { mode: "wan" })).toBe("−0.25万");
  });

  it("uses lowercase k thousands in English", () => {
    expect(formatAxisMoney(2_500, { mode: "wan", locale: "en" })).toBe("2.5k");
    expect(formatAxisMoney(0, { mode: "wan", locale: "en" })).toBe("0");
  });

  it("returns an empty string for NaN", () => {
    expect(formatAxisMoney(Number.NaN, { mode: "wan" })).toBe("");
  });
});

describe("axisMoneyTicks", () => {
  it("never mixes plain thousands with 万 on one axis", () => {
    const tick = axisMoneyTicks([0, 5_000, 10_000, 15_000]);
    expect([0, 5_000, 10_000, 15_000].map(tick)).toEqual(["0", "0.5万", "1万", "1.5万"]);
  });

  it("keeps quarter steps distinct", () => {
    const tick = axisMoneyTicks([0, 2_500, 5_000, 7_500, 10_000]);
    expect([0, 2_500, 5_000, 7_500, 10_000].map(tick)).toEqual(["0", "0.25万", "0.5万", "0.75万", "1万"]);
  });

  it("stays in plain integers when the whole axis is below 1万", () => {
    const tick = axisMoneyTicks([0, 2_500, 5_000]);
    expect([0, 2_500, 5_000].map(tick)).toEqual(["0", "2,500", "5,000"]);
  });

  it("falls back to plain integers for empty or non-finite data", () => {
    expect(axisMoneyTicks([])(1_200)).toBe("1,200");
    expect(axisMoneyTicks([Number.NaN])(1_200)).toBe("1,200");
    expect(axisMoneyTicks([])(Number.NaN)).toBe("");
  });

  it("picks 亿 when the max reaches it", () => {
    const ticks = [0, 50_000_000, 100_000_000, 150_000_000];
    expect(ticks.map(axisMoneyTicks(ticks))).toEqual(["0", "0.5亿", "1亿", "1.5亿"]);
  });

  it("derives decimals once from the smallest step, so ticks of 10+ units are never rounded to integers", () => {
    const ticks = [0, 62_500, 125_000, 187_500, 250_000];
    expect(ticks.map(axisMoneyTicks(ticks))).toEqual(["0", "6.25万", "12.5万", "18.75万", "25万"]);
    const coarse = [0, 50_000, 100_000, 150_000];
    expect(coarse.map(axisMoneyTicks(coarse))).toEqual(["0", "5万", "10万", "15万"]);
    const half = [0, 55_000, 110_000];
    expect(half.map(axisMoneyTicks(half))).toEqual(["0", "5.5万", "11万"]);
  });

  it("caps the derived decimals at maxDecimals", () => {
    const ticks = [0, 12_340, 24_680];
    expect(ticks.map(axisMoneyTicks(ticks, { maxDecimals: 1 }))).toEqual(["0", "1.2万", "2.5万"]);
  });

  it("shows a single value at its own precision", () => {
    expect(axisMoneyTicks([1_286_000])(1_286_000)).toBe("128.6万");
  });

  it("picks the unit with the same promotion rule as formatAxisMoney", () => {
    const rounded = [0, 50_000_000, 99_996_000];
    expect(rounded.map(axisMoneyTicks(rounded))).toEqual(["0", "0.5亿", "1亿"]);
    const nice = [0, 50_000_000, 100_000_000];
    expect(nice.map(axisMoneyTicks(nice))).toEqual(["0", "0.5亿", "1亿"]);
    // 只传数据(最大 9,500万)时仍停在万;轴被取整到 1亿 时应传刻度。
    const data = [0, 95_000_000];
    expect(data.map(axisMoneyTicks(data))).toEqual(["0", "9,500万"]);
  });

  it("treats a max just under 1万 as 万 once rounded", () => {
    expect(axisMoneyTicks([0, 9_999.6])(9_999.6)).toBe("1万");
    expect(axisMoneyTicks([0, 9_999.4])(9_999.4)).toBe("9,999");
  });

  it("uses the max absolute value, so negative extremes pick the unit", () => {
    const ticks = [-1_200_000, 0, 1_000_000];
    expect(ticks.map(axisMoneyTicks(ticks))).toEqual(["−120万", "0", "100万"]);
  });

  it("uses K / M in English", () => {
    const tick = axisMoneyTicks([0, 5_000, 10_000], { locale: "en" });
    expect([0, 5_000, 10_000].map(tick)).toEqual(["0", "5K", "10K"]);
  });

  it("wan mode ignores the data and always uses 万", () => {
    const tick = axisMoneyTicks([0, 500_000], { mode: "wan" });
    expect(tick(2_500)).toBe("0.25万");
    expect(tick(500_000)).toBe("50万");
  });
});

describe("formatAxisInteger / AXIS_INTEGER", () => {
  it("groups and drops decimals", () => {
    expect(formatAxisInteger(12_345)).toBe("12,345");
    expect(formatAxisInteger(3)).toBe("3");
    expect(formatAxisInteger(-1_200)).toBe("−1,200");
    expect(formatAxisInteger(Number.NaN)).toBe("");
  });

  it("exposes the YAxis integer preset", () => {
    expect(AXIS_INTEGER).toEqual({ allowDecimals: false, tickCount: 5 });
  });
});

describe("isPartialMonth", () => {
  it("is true only when the month matches the as-of month", () => {
    expect(isPartialMonth("2026-10", "2026-10-16T10:32:00+08:00")).toBe(true);
    expect(isPartialMonth("2026-10", "2026-10-16")).toBe(true);
    expect(isPartialMonth("2026-10", "2026-10")).toBe(true);
    expect(isPartialMonth("2026-09", "2026-10-16")).toBe(false);
  });

  it("respects month boundaries", () => {
    expect(isPartialMonth("2026-10", "2026-10-31")).toBe(true);
    expect(isPartialMonth("2026-10", "2026-11-01")).toBe(false);
    expect(isPartialMonth("2025-10", "2026-10-16")).toBe(false);
  });

  it("is false for missing or malformed input", () => {
    expect(isPartialMonth(undefined, "2026-10-16")).toBe(false);
    expect(isPartialMonth("2026-10", undefined)).toBe(false);
    expect(isPartialMonth("", "")).toBe(false);
    expect(isPartialMonth("bad", "bad")).toBe(false);
  });
});

describe("shortMonth", () => {
  it("formats months per locale", () => {
    expect(shortMonth("2026-10")).toBe("10月");
    expect(shortMonth("2026-03", "zh-CN")).toBe("3月");
    expect(shortMonth("2026-03", "en")).toBe("Mar");
    expect(shortMonth("2026-12", "en-US")).toBe("Dec");
  });

  it("accepts a full date and returns the input when it cannot be parsed", () => {
    expect(shortMonth("2026-10-16")).toBe("10月");
    expect(shortMonth("bad")).toBe("bad");
    expect(shortMonth("2026-13")).toBe("2026-13");
  });
});

interface Row {
  month: string;
  amount: number | null;
}

const rows = (...entries: Array<[string, number | null]>): Row[] => entries.map(([month, amount]) => ({ month, amount }));
const asOf = (current: string) => ({
  value: (row: Row) => row.amount,
  isPartial: (row: Row) => row.month === current,
});
const shape = (points: Array<{ solid: number | null; partial: number | null }>) =>
  points.map((p) => [p.solid, p.partial]);

describe("splitPartialSeries", () => {
  it("dash: duplicates the last solid point so the dashed segment connects", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["08", 1], ["09", 2], ["10", 3]), asOf("10"));
    expect(shape(points)).toEqual([
      [1, null],
      [2, 2],
      [null, 3],
    ]);
    expect(hasPartial).toBe(true);
    expect(points[2]?.source.month).toBe("10");
  });

  it("dash: a partial row in the middle keeps the later solid points solid", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["08", 1], ["09", 2], ["10", 3]), asOf("09"));
    expect(shape(points)).toEqual([
      [1, 1],
      [null, 2],
      [3, null],
    ]);
    expect(hasPartial).toBe(true);
  });

  it("dash: a lone partial row has nothing to connect to and stays solid", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["10", 3]), asOf("10"));
    expect(shape(points)).toEqual([[3, null]]);
    expect(hasPartial).toBe(false);
  });

  it("dash: a partial row after a gap stays solid", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["09", null], ["10", 3]), asOf("10"));
    expect(shape(points)).toEqual([
      [null, null],
      [3, null],
    ]);
    expect(hasPartial).toBe(false);
  });

  it("dash: consecutive partial rows stay on the dashed line", () => {
    const { points } = splitPartialSeries(rows(["08", 1], ["09", 2], ["10", 3]), {
      value: (row) => row.amount,
      isPartial: (row) => row.month !== "08",
    });
    expect(shape(points)).toEqual([
      [1, 1],
      [null, 2],
      [null, 3],
    ]);
  });

  it("dash is the default and treats null / non-finite values as gaps", () => {
    const { points } = splitPartialSeries(rows(["09", 2], ["10", Number.NaN]), asOf("10"));
    expect(shape(points)).toEqual([
      [2, null],
      [null, null],
    ]);
  });

  it("drop: removes the partial rows entirely", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["09", 2], ["10", 3]), { ...asOf("10"), mode: "drop" });
    expect(shape(points)).toEqual([[2, null]]);
    expect(hasPartial).toBe(false);
  });

  it("keep: plots everything solid", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["09", 2], ["10", 3]), { ...asOf("10"), mode: "keep" });
    expect(shape(points)).toEqual([
      [2, null],
      [3, null],
    ]);
    expect(hasPartial).toBe(false);
  });

  it("returns nothing for empty data in every mode", () => {
    for (const mode of ["dash", "drop", "keep"] as const) {
      expect(splitPartialSeries([], { ...asOf("10"), mode })).toEqual({ points: [], hasPartial: false });
    }
  });

  it("no partial rows → plain solid line", () => {
    const { points, hasPartial } = splitPartialSeries(rows(["08", 1], ["09", 2]), asOf("10"));
    expect(shape(points)).toEqual([
      [1, null],
      [2, null],
    ]);
    expect(hasPartial).toBe(false);
  });
});

describe("chart-theme re-export", () => {
  it("exposes the helpers from ./chart-theme", () => {
    expect(chartTheme.formatAxisMoney(15_000)).toBe("1.5万");
    expect(chartTheme.CHART_HEIGHT).toBe(240);
  });
});

describe("刻度舍入与表格同一套(十进制四舍五入)", () => {
  it("1.005万 按两位是 1.01万,不是 1万", () => {
    expect(formatAxisMoney(10_050, { mode: "wan", maxDecimals: 2 })).toBe("1.01万");
    expect(formatAxisMoney(-10_050, { mode: "wan", maxDecimals: 2 })).toBe("−1.01万");
  });
});
