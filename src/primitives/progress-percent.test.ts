import { describe, expect, it } from "vitest";

import { formatProgressPercent } from "./progress-percent";

describe("formatProgressPercent", () => {
  it("向下取整:差一点没完成时不显示 100%", () => {
    expect(formatProgressPercent(99.9)).toBe("99%");
    expect(formatProgressPercent(37.4)).toBe("37%");
    expect(formatProgressPercent(100)).toBe("100%");
  });

  it("容忍浮点误差(0.29 × 100 = 28.999…)", () => {
    expect(formatProgressPercent(0.29 * 100)).toBe("29%");
  });

  it("夹紧到 0–100,非有限数按 0", () => {
    expect(formatProgressPercent(-5)).toBe("0%");
    expect(formatProgressPercent(250)).toBe("100%");
    expect(formatProgressPercent(Number.NaN)).toBe("0%");
    expect(formatProgressPercent(Number.POSITIVE_INFINITY)).toBe("0%");
  });
});
