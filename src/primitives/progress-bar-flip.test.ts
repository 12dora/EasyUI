import { describe, expect, it } from "vitest";

import { flipSegments, flipTransform } from "./progress-bar-flip";

const seg = (key: string, start: number, width: number) => ({ key, tone: "accent", start, width });

describe("flipSegments", () => {
  it("依次排布各段:起点 = 前面各段宽度之和,保留 key / 色调", () => {
    expect(
      flipSegments([
        { key: "a", tone: "success", width: 40 },
        { key: "b", tone: "danger", width: 10 },
        { key: "c", tone: "accent", width: 5 },
      ]),
    ).toEqual([
      { key: "a", tone: "success", start: 0, width: 40 },
      { key: "b", tone: "danger", start: 40, width: 10 },
      { key: "c", tone: "accent", start: 50, width: 5 },
    ]);
  });
});

describe("flipTransform", () => {
  it("单段增长:新宽 80%,旧宽 10% → 缩到 1/8 并保持左缘", () => {
    expect(flipTransform(seg("a", 0, 10), seg("a", 0, 80))).toBe("translateX(0%) scaleX(0.125)");
  });

  it("单段回落:旧宽大于新宽 → 放大(超出部分被轨道裁掉)", () => {
    expect(flipTransform(seg("a", 0, 80), seg("a", 0, 20))).toBe("translateX(0%) scaleX(4)");
  });

  it("堆叠后段被前段挤动:按新宽的百分比反向平移", () => {
    expect(flipTransform(seg("b", 40, 10), seg("b", 20, 30))).toBe("translateX(66.6667%) scaleX(0.3333)");
  });

  it("几何不变 / 没有旧几何 / 新宽为 0:恒等", () => {
    expect(flipTransform(seg("a", 5, 5), seg("a", 5, 5))).toBe("scaleX(1)");
    expect(flipTransform(undefined, seg("a", 0, 30))).toBe("scaleX(1)");
    expect(flipTransform(seg("a", 0, 30), seg("a", 0, 0))).toBe("scaleX(1)");
  });

  it("旧宽为 0(从空长出来):从 scaleX(0) 开始", () => {
    expect(flipTransform(seg("a", 0, 0), seg("a", 0, 50))).toBe("translateX(0%) scaleX(0)");
  });
});
