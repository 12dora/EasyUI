/**
 * 用户风险:合计行的金额和财务手算对不上差几分钱。合计必须是精确十进制求和,而不是浮点累加。
 */
import { describe, expect, it } from "vitest";

import { sumDecimals } from "./table-decimal";

describe("sumDecimals", () => {
  it("adds decimal strings exactly where floats drift", () => {
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(sumDecimals(["0.1", "0.2"])).toBe("0.3");
    expect(sumDecimals(Array.from({ length: 1000 }, () => "0.01"))).toBe("10.00");
  });

  it("aligns different scales and keeps integers beyond double precision", () => {
    expect(sumDecimals(["1", "0.005"])).toBe("1.005");
    expect(sumDecimals(["9007199254740993", "1"])).toBe("9007199254740994");
  });

  it("accepts numbers, thousand separators, the real minus sign and exponents", () => {
    expect(sumDecimals([0.1, 0.2])).toBe("0.3");
    expect(sumDecimals(["1,234.50", "−34.5"])).toBe("1200.00");
    expect(sumDecimals(["1e-7", "0.0000001"])).toBe("0.0000002");
  });

  it("handles signs and cancels to zero without a stray minus", () => {
    expect(sumDecimals(["-1.5", "-2.25"])).toBe("-3.75");
    expect(sumDecimals(["-0.5", "0.5"])).toBe("0.0");
    expect(sumDecimals(["-0.05"])).toBe("-0.05");
  });

  it("skips values that are not decimals and sums nothing to zero", () => {
    expect(sumDecimals(["12.5", null, undefined, "", "abc", "0x10", Number.NaN, "1e999", {}, "7.5"])).toBe("20.0");
    expect(sumDecimals([])).toBe("0");
  });
});
