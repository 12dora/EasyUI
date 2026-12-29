import { describe, expect, it } from "vitest";

import {
  bandLayout,
  barChartHeight,
  barPadLeft,
  barValue,
  chartTransitionKey,
  clampTooltipPosition,
  fitLabel,
  lineSegments,
  linePath,
  lineValue,
  linearScale,
  nearestIndexByX,
  niceMax,
  niceStep,
  niceTicks,
  pieSlices,
  pieTotal,
  pieValue,
  seriesColor,
  seriesColorMap,
} from "./geometry";
import type { ChartPoint } from "./types";

describe("niceTicks / niceMax", () => {
  it("上沿取好看的整数档", () => {
    expect(niceMax(9500)).toBe(10000);
    expect(niceMax(4000)).toBe(4000);
    expect(niceMax(0.3)).toBeCloseTo(0.3);
  });

  it("刻度从 0 等距到上沿,步长 1/2/2.5/5", () => {
    expect(niceTicks(9500)).toEqual({ min: 0, max: 10000, step: 2500, ticks: [0, 2500, 5000, 7500, 10000] });
    expect(niceTicks(5500).ticks).toEqual([0, 2000, 4000, 6000]);
  });

  it("计数轴步长恒为整数", () => {
    const { step, ticks } = niceTicks(3, { integer: true });
    expect(step).toBe(1);
    expect(ticks).toEqual([0, 1, 2, 3]);
    expect(niceTicks(0.4, { integer: true }).ticks.every(Number.isInteger)).toBe(true);
  });

  it("没有数据(0 / 负 / NaN)时给出可画的空轴", () => {
    for (const raw of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = niceTicks(raw);
      expect(result.max).toBe(1);
      expect(result.ticks[0]).toBe(0);
    }
    expect(niceTicks(0, { integer: true }).max).toBe(4);
  });

  it("有负值:轴向 0 线以下延伸,0 总在刻度里,步长按总跨度定", () => {
    expect(niceTicks(300, { min: -100 })).toEqual({ min: -100, max: 300, step: 100, ticks: [-100, 0, 100, 200, 300] });
    expect(niceTicks(300, { min: -120 }).ticks).toEqual([-200, 0, 200, 400]);
    const allNegative = niceTicks(0, { min: -45 });
    expect(allNegative.max).toBe(0);
    expect(allNegative.min).toBeLessThanOrEqual(-45);
    expect(allNegative.ticks).toContain(0);
    expect(niceTicks(-10, { min: Number.NaN })).toMatchObject({ min: 0, max: 1 });
    expect(Object.is(niceTicks(10, { min: -10 }).ticks.find((tick) => tick === 0), -0)).toBe(false);
  });

  it("niceStep 不小于原始步长", () => {
    expect(niceStep(130)).toBe(200);
    expect(niceStep(0.3, true)).toBe(1);
    expect(niceStep(0)).toBe(0.25);
  });

  it("消除浮点噪声", () => {
    expect(niceTicks(0.3).ticks).toEqual([0, 0.1, 0.2, 0.3]);
  });
});

describe("比例尺 / 分类带", () => {
  it("linearScale 做线性映射,domain 退化时落在起点", () => {
    const y = linearScale([0, 100], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(50)).toBe(100);
    expect(y(100)).toBe(0);
    expect(linearScale([5, 5], [10, 20])(5)).toBe(10);
  });

  it("bandLayout 等分槽并让条在槽内居中", () => {
    const bands = bandLayout(4, 0, 400, { padding: 0.2 });
    expect(bands).toHaveLength(4);
    expect(bands[0]).toMatchObject({ slotStart: 0, slotSize: 100, size: 80, start: 10, center: 50 });
    expect(bands[3]?.center).toBe(350);
  });

  it("bandLayout 限制单条最大宽度,数据为空返回空", () => {
    expect(bandLayout(1, 0, 400, { maxSize: 56 })[0]?.size).toBe(56);
    expect(bandLayout(0, 0, 400)).toEqual([]);
  });

  it("nearestIndexByX 吸附最近点", () => {
    expect(nearestIndexByX([10, 50, 90], 62)).toBe(1);
    expect(nearestIndexByX([10, 50, 90], 1000)).toBe(2);
    expect(nearestIndexByX([], 3)).toBe(-1);
  });
});

describe("折线路径", () => {
  const a = { x: 0, y: 10 };
  const b = { x: 10, y: 20 };
  const c = { x: 20, y: 30 };

  it("null 断开成多段,孤点单独成段", () => {
    const segments = lineSegments([a, null, b, c, null, a]);
    expect(segments.map((segment) => segment.length)).toEqual([1, 2, 1]);
    expect(linePath(segments)).toBe("M 0 10 M 10 20 L 20 30 M 0 10");
  });

  it("connectNulls 时跨过缺口连成一段", () => {
    expect(lineSegments([a, null, b], true)).toEqual([[a, b]]);
  });

  it("全是缺口时没有路径", () => {
    expect(linePath(lineSegments([null, null]))).toBe("");
  });
});

describe("lineValue", () => {
  it("缺失返回 null,负值保留", () => {
    expect(lineValue({ label: "a", value: null })).toBeNull();
    expect(lineValue({ label: "a", value: Number.NaN })).toBeNull();
    expect(lineValue({ label: "a", value: Number.POSITIVE_INFINITY })).toBeNull();
    expect(lineValue({ label: "a", value: -5 })).toBe(-5);
    expect(lineValue({ label: "a", value: 7.5 })).toBe(7.5);
  });
});

describe("fitLabel", () => {
  it("按宽度截断,CJK 按 1em", () => {
    expect(fitLabel("Short", 100, 11)).toBe("Short");
    expect(fitLabel("示例分类名", 11 * 3, 11)).toBe("示例…");
    expect(fitLabel("abc", 0, 11)).toBe("");
    expect(fitLabel("", 50, 11)).toBe("");
  });
});

describe("barChartHeight / barPadLeft", () => {
  it("随行数增长并夹在 120–360", () => {
    expect(barChartHeight(0)).toBe(120);
    expect(barChartHeight(1)).toBe(120);
    expect(barChartHeight(10)).toBe(304);
    expect(barChartHeight(10)).toBeGreaterThan(barChartHeight(2));
    expect(barChartHeight(200)).toBe(360);
    expect(barChartHeight(5, { min: 200 })).toBe(200);
  });

  it("标签槽 30% 宽,夹在 88–260", () => {
    expect(barPadLeft(200)).toBe(88);
    expect(barPadLeft(640)).toBe(192);
    expect(barPadLeft(2000)).toBe(260);
  });

  it("给了标签:按最长标签收窄,不超过上限,不低于 40", () => {
    // 三个汉字 11px = 33 → 33 + 16 = 49;长标签仍封顶在 30% 槽里(截断)。
    expect(barPadLeft(1200, ["欧阳明", "李四"])).toBe(49);
    expect(barPadLeft(1200, ["华东区域重点客户季度经营分析负责人及其下属全部联系人"])).toBe(260);
    expect(barPadLeft(200, ["华东区域重点客户"])).toBe(88);
    expect(barPadLeft(1200, ["A"])).toBe(40);
    expect(barPadLeft(1200, [])).toBe(40);
  });
});

describe("pieSlices", () => {
  const geometry = { cx: 100, cy: 100, outer: 80, inner: 40 };
  const colors = ["red", "green"];

  it("pieTotal / pieValue 把 null、NaN、负值当 0;barValue 只把缺失当 0、负值保留", () => {
    const data: ChartPoint[] = [
      { label: "a", value: 5 },
      { label: "b", value: null },
      { label: "c", value: -3 },
      { label: "d", value: Number.NaN },
    ];
    expect(pieTotal(data)).toBe(5);
    expect(pieValue(data[2] as ChartPoint)).toBe(0);
    expect(barValue(data[2] as ChartPoint)).toBe(-3);
    expect(barValue(data[1] as ChartPoint)).toBe(0);
    expect(barValue(data[3] as ChartPoint)).toBe(0);
  });

  it("占比按值比例,颜色循环取", () => {
    const slices = pieSlices(
      [
        { label: "a", value: 1 },
        { label: "b", value: 3 },
        { label: "c", value: 0 },
      ],
      4,
      geometry,
      colors,
    );
    expect(slices.map((slice) => slice.ratio)).toEqual([0.25, 0.75, 0]);
    expect(slices.map((slice) => slice.fill)).toEqual(["red", "green", "red"]);
    expect(slices[0]?.d).toMatch(/^M .* A 80 80 0 0 1 .* L .* A 40 40 0 0 0 .* Z$/);
    expect(slices[1]?.d).toContain("A 80 80 0 1 1");
    expect(slices[2]?.d).toBeNull();
    expect(slices.every((slice) => !slice.fullCircle)).toBe(true);
  });

  it("100% 单类用两段 180° 弧,标记 fullCircle", () => {
    const [slice] = pieSlices([{ label: "Only", value: 100 }], 100, geometry, colors);
    expect(slice?.fullCircle).toBe(true);
    expect(slice?.d?.match(/A 80 80 0 1 1/g)).toHaveLength(2);
    expect(slice?.d?.match(/A 40 40 0 1 0/g)).toHaveLength(2);
  });

  it("总和为 0 没有扇区", () => {
    expect(pieSlices([{ label: "a", value: 0 }], 0, geometry, colors)).toEqual([]);
  });

  it("缺色板时退回 currentColor", () => {
    expect(seriesColor([], 3)).toBe("currentColor");
    expect(seriesColor(colors, 3)).toBe("green");
  });
});

describe("seriesColorMap / chartTransitionKey", () => {
  it("series 按首次出现顺序编号,无 series 归到空键", () => {
    const map = seriesColorMap([
      { label: "1", value: 1, series: "B" },
      { label: "2", value: 2, series: "A" },
      { label: "3", value: 3, series: "B" },
      { label: "4", value: 4 },
    ]);
    expect([...map.entries()]).toEqual([
      ["B", 0],
      ["A", 1],
      ["", 2],
    ]);
  });

  it("指标或数据变化键就变,相同则稳定", () => {
    const data: ChartPoint[] = [{ label: "a", value: 1 }];
    expect(chartTransitionKey("m", data)).toBe(chartTransitionKey("m", [{ label: "a", value: 1 }]));
    expect(chartTransitionKey("m", data)).not.toBe(chartTransitionKey("n", data));
    expect(chartTransitionKey("m", data)).not.toBe(chartTransitionKey("m", [{ label: "a", value: 2 }]));
    expect(chartTransitionKey("m", [{ label: "a", value: null }])).not.toBe(chartTransitionKey("m", [{ label: "a", value: 0 }]));
    expect(chartTransitionKey(undefined, [])).toBe("metric:0:2166136261");
  });
});

describe("clampTooltipPosition", () => {
  const container = { width: 400, height: 240 };
  const tooltip = { width: 100, height: 40 };

  it("默认放在光标右下", () => {
    expect(clampTooltipPosition({ x: 50, y: 50 }, container, tooltip)).toEqual({ left: 62, top: 62 });
  });

  it("靠右翻到光标左侧,靠下翻到上方", () => {
    expect(clampTooltipPosition({ x: 380, y: 220 }, container, tooltip)).toEqual({ left: 268, top: 168 });
  });

  it("两侧都放不下时夹在容器内", () => {
    const { left, top } = clampTooltipPosition({ x: 5, y: 5 }, { width: 90, height: 30 }, tooltip);
    expect(left).toBe(4);
    expect(top).toBe(4);
  });

  it("未测量时用估算尺寸", () => {
    const { left } = clampTooltipPosition({ x: 390, y: 10 }, container);
    expect(left).toBeLessThan(390);
  });
});
