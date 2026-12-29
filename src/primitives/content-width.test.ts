/**
 * 用户风险:筛选栏控件的内容宽估窄了(中文按 1 个字宽算)就截出省略号;各尺寸档内边距不同,大档估成小档同样截断。
 */
import { describe, expect, it } from "vitest";

import { controlContentWidth, textWidthUnits } from "./content-width";

describe("controlContentWidth", () => {
  it("中文与全角标点按 2ch,半角按 1ch", () => {
    expect(textWidthUnits("2026 年第 3 季度（预估）")).toBe(8 + 8 * 2);
    expect(textWidthUnits("2026-Q4")).toBe(7);
    expect(textWidthUnits("")).toBe(0);
  });

  it("取最宽的一段,加该尺寸档的内边距与图标位", () => {
    expect(controlContentWidth(["全年", "2026-12", "请选择月份"], "sm")).toBe("calc(10ch + 3rem)");
    expect(controlContentWidth(["请选择月份"])).toBe("calc(10ch + 3.25rem)");
    expect(controlContentWidth(["请选择月份"], "lg")).toBe("calc(10ch + 3.5rem)");
  });
});
