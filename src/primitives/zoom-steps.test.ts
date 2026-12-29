/**
 * 用户风险:缩放档位步进在端点越界、在非整档位处原地卡住,或反向无法回到上一档。
 */
import { describe, expect, it } from "vitest";
import { nextZoomStep } from "./zoom-steps";

const LADDER = [25, 50, 100, 150, 200] as const;

describe("nextZoomStep", () => {
  it("从档位内或档位间走到相邻档位,吸收 0.5 容差避免原地踏步", () => {
    expect(nextZoomStep(100, "in", LADDER)).toBe(150);
    expect(nextZoomStep(100.3, "in", LADDER)).toBe(150);
    expect(nextZoomStep(149.6, "in", LADDER)).toBe(200);
    expect(nextZoomStep(100, "out", LADDER)).toBe(50);
    expect(nextZoomStep(103, "out", LADDER)).toBe(100);
    expect(nextZoomStep(50.4, "out", LADDER)).toBe(25);
  });

  it("到达两端或超出范围时停在端点,不会越界", () => {
    expect(nextZoomStep(200, "in", LADDER)).toBe(200);
    expect(nextZoomStep(250, "in", LADDER)).toBe(200);
    expect(nextZoomStep(25, "out", LADDER)).toBe(25);
    expect(nextZoomStep(10, "out", LADDER)).toBe(25);
  });

  it("空档位表原样返回,单档位表始终停在唯一档位", () => {
    expect(nextZoomStep(80, "in", [])).toBe(80);
    expect(nextZoomStep(80, "out", [100])).toBe(100);
    expect(nextZoomStep(80, "in", [100])).toBe(100);
  });
});
