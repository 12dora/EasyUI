import { describe, expect, it } from "vitest";

import { TICK_GAP, categoryTicks, defaultCategoryTick, type CategoryTick } from "./category-ticks";
import { AXIS_FONT, labelWidth } from "./geometry";
import type { ChartCategoryTick } from "./types";

function months(count: number, startYear = 2023): string[] {
  return Array.from({ length: count }, (_, index) => {
    const year = startYear + Math.floor(index / 12);
    return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
}

/** 从 2025-01-01 起的日期:`iso` = `YYYY-MM-DD`,否则 `1月2日`。 */
function days(count: number, iso = false): string[] {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(2025, 0, 1 + index));
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    return iso ? `2025-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}` : `${month}月${day}日`;
  });
}

/** 等距分类(中心 = 下标 × slot),图区足够宽、不触发夹边。 */
function ticksAt(labels: readonly string[], slot: number, tick?: ChartCategoryTick): CategoryTick[] {
  return categoryTicks(labels, labels.map((_, index) => index * slot), [-1e6, 1e6], tick);
}

/** 相邻显示的标签(居中)互不重叠,且至少隔 TICK_GAP。 */
function expectNoOverlap(ticks: readonly CategoryTick[]): void {
  for (let position = 1; position < ticks.length; position += 1) {
    const a = ticks[position - 1] as CategoryTick;
    const b = ticks[position] as CategoryTick;
    const half = (labelWidth(a.text, AXIS_FONT) + labelWidth(b.text, AXIS_FONT)) / 2;
    expect(b.x - a.x).toBeGreaterThanOrEqual(half + TICK_GAP - 1e-9);
  }
}

describe("categoryTicks 抽样", () => {
  it("宽松时全部显示,月序列紧凑书写", () => {
    expect(ticksAt(months(5), 40).map((tick) => tick.text)).toEqual(["2023", "02", "03", "04", "05"]);
  });

  it("空 / 单点", () => {
    expect(ticksAt([], 10)).toEqual([]);
    expect(ticksAt(["x"], 1)).toEqual([{ index: 0, text: "x", x: 0 }]);
  });

  it("密集日序列(1月2日):按文字宽度抽样,不截断、不重叠,首尾保留", () => {
    const labels = days(200);
    const slot = 2.9;
    const ticks = ticksAt(labels, slot);
    expect(ticks[0]?.index).toBe(0);
    expect(ticks[ticks.length - 1]?.index).toBe(199);
    expect(ticks.length).toBeGreaterThan(3);
    for (const tick of ticks) expect(tick.text).toBe(labels[tick.index]);
    expectNoOverlap(ticks);
  });

  it("首尾放不下时只留首个", () => {
    expect(ticksAt(["2025年1月1日", "2025年1月2日"], 20).map((tick) => tick.index)).toEqual([0]);
  });

  it("YYYY-MM 密集序列中间只落在季度起点", () => {
    const labels = months(36);
    const ticks = ticksAt(labels, 8);
    const middle = ticks.slice(1, -1);
    expect(middle.length).toBeGreaterThan(0);
    for (const tick of middle) expect(["01", "04", "07", "10"]).toContain(labels[tick.index]?.slice(5));
    expectNoOverlap(ticks);
  });

  it("YYYY-MM-DD 密集序列中间落在换月处", () => {
    const labels = days(120, true);
    const ticks = ticksAt(labels, 3);
    const middle = ticks.slice(1, -1);
    expect(middle.length).toBeGreaterThan(0);
    for (const tick of middle) expect(labels[tick.index]?.slice(8)).toBe("01");
    expectNoOverlap(ticks);
  });

  it("30 天日序列只跨一个月界:典型 640px 宽度仍有 ≥5 个刻度,换月处保留、不重叠", () => {
    const labels = Array.from({ length: 30 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 10, 15 + index));
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
    });
    expect(labels[0]).toBe("2026-11-15");
    expect(labels[29]).toBe("2026-12-14");
    const slot = 640 / 30;
    const ticks = categoryTicks(labels, labels.map((_, index) => (index + 0.5) * slot), [0, 640]);
    expect(ticks.length).toBeGreaterThanOrEqual(5);
    expect(ticks[0]?.index).toBe(0);
    expect(ticks[ticks.length - 1]?.index).toBe(29);
    expect(ticks.map((tick) => tick.index)).toContain(labels.indexOf("2026-12-01"));
    expect(ticks.map((tick) => tick.index)).toEqual([...ticks.map((tick) => tick.index)].sort((a, b) => a - b));
    expectNoOverlap(ticks);
  });

  it("季度起点间距不够时退回等间隔", () => {
    const labels = months(6);
    const ticks = ticksAt(labels, 12);
    expect(ticks[0]?.index).toBe(0);
    expect(ticks[ticks.length - 1]?.index).toBe(5);
    expectNoOverlap(ticks);
  });
});

describe("categoryTicks 长标签与夹边", () => {
  it("长分类名:抽样后放得下的不截断;超过 6em 上限的才截断", () => {
    const names = Array.from({ length: 20 }, (_, index) => `华东地区${index}`);
    const thinned = ticksAt(names, 30);
    expect(thinned.every((tick) => !tick.text.endsWith("…"))).toBe(true);
    expectNoOverlap(thinned);
    const long = ["华东地区客户服务事业部", "华南地区客户服务事业部"];
    expect(ticksAt(long, 100).map((tick) => tick.text)).toEqual(["华东地区客…", "华南地区客…"]);
  });

  it("首尾标签夹在图区内,不伸出左右沿;夹边后仍不重叠", () => {
    const labels = ["2025-01-01", "2025-01-02", "2025-01-03", "2025-01-04"];
    const centers = [40, 140, 240, 340];
    const ticks = categoryTicks(labels, centers, [40, 340]);
    const first = ticks[0] as CategoryTick;
    const last = ticks[ticks.length - 1] as CategoryTick;
    expect(first.x - labelWidth(first.text, AXIS_FONT) / 2).toBeGreaterThanOrEqual(40);
    expect(last.x + labelWidth(last.text, AXIS_FONT) / 2).toBeLessThanOrEqual(340 + 1e-9);
    expect(ticks.find((tick) => tick.index === 1)?.x).toBe(140);
    expectNoOverlap(ticks);
    const tight = categoryTicks(days(40), days(40).map((_, index) => index * 6), [0, 39 * 6]);
    expect(tight[0]?.x).toBeGreaterThan(0);
    expectNoOverlap(tight);
  });
});

describe("categoryTicks + categoryTick", () => {
  it("categoryTick:只写宿主给的文字,null 处不写;放得下时全部保留", () => {
    const labels = days(181);
    const monthStart = (label: string): string | null => (label.endsWith("月1日") ? label.replace(/1日$/, "") : null);
    const ticks = ticksAt(labels, 3, monthStart);
    expect(ticks.map((tick) => tick.text)).toEqual(["1月", "2月", "3月", "4月", "5月", "6月"]);
    expect(ticks.map((tick) => labels[tick.index]?.endsWith("月1日"))).toEqual(ticks.map(() => true));
  });

  it("categoryTick 选出的标签会相撞时仍自动抽样", () => {
    const labels = days(181);
    const monthStart = (label: string): string | null => (label.endsWith("月1日") ? label.replace(/1日$/, "") : null);
    const slot = 0.5;
    const ticks = ticksAt(labels, slot, monthStart);
    expect(ticks.length).toBeLessThan(6);
    expect(ticks[0]?.text).toBe("1月");
    expectNoOverlap(ticks);
  });

  it("categoryTick 收到下标与全部标签", () => {
    const seen: [string, number, number][] = [];
    ticksAt(["a", "b"], 50, (label, index, labels) => {
      seen.push([label, index, labels.length]);
      return label;
    });
    expect(seen).toEqual([
      ["a", 0, 2],
      ["b", 1, 2],
    ]);
  });
});

describe("defaultCategoryTick", () => {
  it("月 / 季:首个与年初写年份,其余写周期;日:`M/D`,首个与元旦 `YYYY/M/D`;其它原样", () => {
    expect(defaultCategoryTick("2024-01", 3)).toBe("2024");
    expect(defaultCategoryTick("2024-05", 0)).toBe("2024");
    expect(defaultCategoryTick("2024-05", 4)).toBe("05");
    expect(defaultCategoryTick("2024-Q3", 5)).toBe("Q3");
    expect(defaultCategoryTick("2024-Q1", 5)).toBe("2024");
    expect(defaultCategoryTick("2024-03-01", 2)).toBe("3/1");
    expect(defaultCategoryTick("2024-12-31", 2)).toBe("12/31");
    expect(defaultCategoryTick("2024-03-09", 0)).toBe("2024/3/9");
    expect(defaultCategoryTick("2024-01-01", 2)).toBe("2024/1/1");
    expect(defaultCategoryTick("华东", 1)).toBe("华东");
  });
});
