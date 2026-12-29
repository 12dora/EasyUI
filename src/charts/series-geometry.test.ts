import { describe, expect, it } from "vitest";

import { niceTicks } from "./geometry";
import { DOT_MIN_SPACING, alignedTicks, areaPath, categoryStacks, divergingIndex, incompleteIndex, legendRow, ordinalIndex, restingDots, sequentialIndex, splitIncomplete } from "./series-geometry";
import type { ChartPoint } from "./types";

const STACKED: ChartPoint[] = [
  { label: "1月", value: 30, series: "线上" },
  { label: "1月", value: 20, series: "线下" },
  { label: "2月", value: -10, series: "线下" },
  { label: "2月", value: 40, series: "线上" },
  { label: "2月", value: -5, series: "退货" },
];

describe("categoryStacks", () => {
  it("不堆叠:每个点自成一类,负值段从 0 往下", () => {
    const stacks = categoryStacks([
      { label: "a", value: 5 },
      { label: "b", value: -3 },
      { label: "c", value: null },
    ]);
    expect(stacks.categories.map((category) => category.label)).toEqual(["a", "b", "c"]);
    expect(stacks.segments.map((segment) => [segment.start, segment.end])).toEqual([
      [0, 5],
      [0, -3],
      [0, 0],
    ]);
    expect(stacks).toMatchObject({ min: -3, max: 5, series: [""] });
  });

  it("堆叠:同 label 合成一类,按序列首次出现顺序叠,正负各成一堆", () => {
    const stacks = categoryStacks(STACKED, true);
    expect(stacks.series).toEqual(["线上", "线下", "退货"]);
    expect(stacks.categories.map((category) => category.label)).toEqual(["1月", "2月"]);
    const second = stacks.categories[1];
    expect(second?.segments.map((segment) => [segment.series, segment.start, segment.end])).toEqual([
      ["线上", 0, 40],
      ["线下", 0, -10],
      ["退货", -10, -15],
    ]);
    expect(second).toMatchObject({ total: 25, positive: 40, negative: -15 });
    expect(stacks).toMatchObject({ min: -15, max: 50 });
  });

  it("键盘顺序分类优先,并记住原数据下标", () => {
    const stacks = categoryStacks(STACKED, true);
    expect(stacks.segments.map((segment) => segment.order)).toEqual([0, 1, 2, 3, 4]);
    expect(stacks.segments.map((segment) => segment.pointIndex)).toEqual([0, 1, 3, 2, 4]);
    expect(stacks.segments.map((segment) => segment.category)).toEqual([0, 0, 1, 1, 1]);
  });

  it("空数据", () => {
    expect(categoryStacks([], true)).toMatchObject({ categories: [], segments: [], min: 0, max: 0 });
  });
});

describe("alignedTicks", () => {
  it("副轴与主轴同样多的格子、0 线同位", () => {
    const primary = niceTicks(300, { min: -100 });
    const secondary = alignedTicks(primary, -2, 18);
    expect(secondary?.ticks).toEqual([-10, 0, 10, 20, 30]);
    expect(secondary?.ticks).toHaveLength(primary.ticks.length);
  });

  it("全正主轴配全正副轴", () => {
    const secondary = alignedTicks(niceTicks(10000), 0, 0.37);
    expect(secondary?.ticks).toEqual([0, 0.1, 0.2, 0.3, 0.4]);
  });

  it("副轴有负值而主轴 0 线以下没有格子:对不齐,返回 null", () => {
    expect(alignedTicks(niceTicks(100), -5, 10)).toBeNull();
  });

  it("计数轴步长取整", () => {
    expect(alignedTicks(niceTicks(100), 0, 2, true)?.step).toBe(1);
  });
});

describe("色阶", () => {
  it("ordinalIndex 按位置均匀铺满色阶,首个最浅、末个最深", () => {
    expect([0, 1, 2, 3, 4].map((position) => ordinalIndex(position, 5, 7))).toEqual([0, 2, 3, 5, 6]);
    expect([0, 1].map((position) => ordinalIndex(position, 2, 7))).toEqual([0, 6]);
    expect(ordinalIndex(0, 1, 7)).toBe(6);
    expect(ordinalIndex(9, 3, 7)).toBe(6);
  });

  it("sequentialIndex 等分档,端点落在首末档", () => {
    expect(sequentialIndex(0, 0, 70, 7)).toBe(0);
    expect(sequentialIndex(35, 0, 70, 7)).toBe(3);
    expect(sequentialIndex(70, 0, 70, 7)).toBe(6);
    expect(sequentialIndex(5, 5, 5, 7)).toBe(6);
  });

  it("divergingIndex:0 为中点,正负按绝对值分档", () => {
    expect(divergingIndex(0, 10, 3)).toEqual({ side: "mid", index: 0 });
    expect(divergingIndex(-10, 10, 3)).toEqual({ side: "negative", index: 2 });
    expect(divergingIndex(2, 10, 3)).toEqual({ side: "positive", index: 0 });
    expect(divergingIndex(5, 10, 3)).toEqual({ side: "positive", index: 1 });
  });
});

describe("面积 / 未完成期", () => {
  it("areaPath 每段闭合到 0 线,孤点不成面", () => {
    const d = areaPath(
      [
        [
          { x: 0, y: 10 },
          { x: 10, y: 5 },
        ],
        [{ x: 30, y: 2 }],
      ],
      50,
    );
    expect(d).toBe("M 0 10 L 10 5 L 10 50 L 0 50 Z");
  });

  it("splitIncomplete 从前一个有值点接上虚线段", () => {
    const split = splitIncomplete([1, 2, null, 4, 5], 3);
    expect(split.complete).toEqual([1, 2, null, null, null]);
    expect(split.incomplete).toEqual([null, 2, null, 4, 5]);
  });

  it("splitIncomplete 越界时全部算完成期", () => {
    expect(splitIncomplete([1, 2], -1).incomplete).toEqual([null, null]);
    expect(splitIncomplete([1, 2], 5).complete).toEqual([1, 2]);
  });

  it("incompleteIndex 按标签找", () => {
    expect(incompleteIndex(["2025-05", "2025-06"], "2025-06")).toBe(1);
    expect(incompleteIndex(["2025-05"], "2025-06")).toBe(-1);
    expect(incompleteIndex(["2025-05"], undefined)).toBe(-1);
  });
});

describe("legendRow", () => {
  const options = { fontSize: 12, swatch: 16, gap: 14, moreWidth: 44 };

  it("放得下就全排", () => {
    const layout = legendRow(["线上", "线下"], 300, options);
    expect(layout.hidden).toBe(0);
    expect(layout.slots.map((slot) => slot.x)).toEqual([0, 16 + 24 + 14]);
  });

  it("放不下省略并给「+N」留位置,至少留一项", () => {
    const layout = legendRow(["华东地区", "华南地区", "华北地区", "西南地区"], 160, options);
    expect(layout.slots.length).toBeGreaterThan(0);
    expect(layout.hidden).toBe(4 - layout.slots.length);
    const last = layout.slots[layout.slots.length - 1];
    expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(160 - 44);
    expect(legendRow(["很长很长很长很长很长的序列名"], 40, options).slots).toHaveLength(1);
  });
});

describe("restingDots", () => {
  const at = (x: number) => ({ x, y: 0 });
  const points = [at(0), at(1), null, at(3), null, at(5), at(6)];

  it("稀疏(间距 ≥ DOT_MIN_SPACING):全部有值点", () => {
    expect([...restingDots(points, DOT_MIN_SPACING)]).toEqual([0, 1, 3, 5, 6]);
  });

  it("密集:只留前后都缺失的孤点", () => {
    expect([...restingDots(points, 4)]).toEqual([3]);
    expect(restingDots([at(0), at(1), at(2)], 4).size).toBe(0);
  });

  it("密集 + connectNulls:只有全图唯一的有值点", () => {
    expect(restingDots(points, 4, true).size).toBe(0);
    expect([...restingDots([null, at(1), null], 4, true)]).toEqual([1]);
  });
});
