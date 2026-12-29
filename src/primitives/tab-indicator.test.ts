/**
 * 用户风险:指示条停错位置 —— 越界 key / 未量到宽度时从 0 滑进来、折行时落到错的一行、
 * 竖向条仍按横向量、pill 底色块缺了交叉轴的高度。纯函数,无需 DOM。
 */
import { describe, expect, it } from "vitest";

import { tabIndicatorMetrics, type TabRect } from "./tab-indicator";

describe("tabIndicatorMetrics", () => {
  const RECTS: readonly TabRect[] = [
    { key: "a", left: 0, width: 80 },
    { key: "b", left: 80, width: 72 },
  ];

  it("copies the active tab's offset and width", () => {
    expect(tabIndicatorMetrics(RECTS, "b")).toEqual({ axis: "x", offset: 80, size: 72, crossOffset: 0, crossSize: 0 });
    expect(tabIndicatorMetrics(RECTS, "a")).toEqual({ axis: "x", offset: 0, size: 80, crossOffset: 0, crossSize: 0 });
  });

  it("hides the indicator for an off-strip key or an unmeasured tab", () => {
    expect(tabIndicatorMetrics(RECTS, "missing")).toBeNull();
    expect(tabIndicatorMetrics([{ key: "a", left: 0, width: 0 }], "a")).toBeNull();
    expect(tabIndicatorMetrics([], "a")).toBeNull();
  });

  it("hides the indicator when the tabs wrap onto more than one row", () => {
    expect(tabIndicatorMetrics([{ key: "a", left: 0, width: 80, top: 0 }, { key: "b", left: 0, width: 80, top: 32 }], "a")).toBeNull();
    expect(tabIndicatorMetrics([{ key: "a", left: 0, width: 80, top: 4 }, { key: "b", left: 80, width: 80, top: 4 }], "b")).toEqual({ axis: "x", offset: 80, size: 80, crossOffset: 4, crossSize: 0 });
  });

  it("measures top / height on the vertical axis and hides it when the column wraps", () => {
    const column: readonly TabRect[] = [
      { key: "a", left: 0, width: 120, top: 0, height: 36 },
      { key: "b", left: 0, width: 120, top: 36, height: 40 },
    ];
    expect(tabIndicatorMetrics(column, "b", "y")).toEqual({ axis: "y", offset: 36, size: 40, crossOffset: 0, crossSize: 120 });
    expect(tabIndicatorMetrics([...column, { key: "c", left: 120, width: 120, top: 0, height: 36 }], "a", "y")).toBeNull();
  });
});

describe("tabIndicatorMetrics · pill box", () => {
  it("横向:沿轴取 left / width,交叉轴取 top / height(底色块的整框)", () => {
    const row: readonly TabRect[] = [
      { key: "a", left: 4, width: 72, top: 2, height: 28 },
      { key: "b", left: 80, width: 64, top: 2, height: 28 },
    ];
    expect(tabIndicatorMetrics(row, "b")).toEqual({ axis: "x", offset: 80, size: 64, crossOffset: 2, crossSize: 28 });
  });
});
