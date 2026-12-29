/**
 * 数字格式化:后端下发十进制字符串、负号用真减号、紧凑单位按语言切换。
 * 这些都是纯字符串契约,回归时界面不会报错,只会悄悄显示错的数,所以逐条钉住。
 */
import { describe, expect, it, vi } from "vitest";

import {
  MINUS_SIGN,
  formatMoney,
  formatNumber,
  formatPercent,
  formatQuantity,
  formatReadableMoney,
  formatReadableWeight,
  clampDecimals,
  inferDecimals,
  toFiniteNumber,
} from "./format";

describe("toFiniteNumber", () => {
  it("接受数字与十进制字符串,去掉千分位与空白", () => {
    expect(toFiniteNumber(12.5)).toBe(12.5);
    expect(toFiniteNumber(" 1,234.5000 ")).toBe(1234.5);
    expect(toFiniteNumber(`${MINUS_SIGN}3`)).toBe(-3);
  });

  it("只接受普通十进制字符串:十六进制 / 二进制 / Infinity / 多个小数点都拒绝", () => {
    expect(toFiniteNumber("0x10")).toBeNull();
    expect(toFiniteNumber("0b1")).toBeNull();
    expect(toFiniteNumber("0o7")).toBeNull();
    expect(toFiniteNumber("Infinity")).toBeNull();
    expect(toFiniteNumber("1.2.3")).toBeNull();
    expect(toFiniteNumber("+.5")).toBe(0.5);
    expect(toFiniteNumber("1e3")).toBe(1000);
    expect(toFiniteNumber("-2.5E-1")).toBe(-0.25);
    expect(toFiniteNumber("12.")).toBe(12);
  });

  it("空串、非数字、无穷与空值返回 null", () => {
    expect(toFiniteNumber("")).toBeNull();
    expect(toFiniteNumber("abc")).toBeNull();
    expect(toFiniteNumber(Number.POSITIVE_INFINITY)).toBeNull();
    expect(toFiniteNumber(null)).toBeNull();
    expect(toFiniteNumber(undefined)).toBeNull();
  });
});

describe("formatNumber", () => {
  it("默认千分位、最多两位小数、不补零", () => {
    expect(formatNumber(1234.5)).toBe("1,234.5");
    expect(formatNumber(1234)).toBe("1,234");
    expect(formatNumber(1.23456)).toBe("1.23");
  });

  it("固定小数位补零;字符串输入同样处理", () => {
    expect(formatNumber("1234.5", { decimals: 2 })).toBe("1,234.50");
  });

  it("负数用真正的减号 U+2212", () => {
    const text = formatNumber("-1234.567", { decimals: 2 });
    expect(text).toBe(`${MINUS_SIGN}1,234.57`);
    expect(text).not.toContain("-");
  });

  it("舍入成 0 的负数不带负号", () => {
    expect(formatNumber(-0.001, { decimals: 2 })).toBe("0.00");
    expect(formatNumber(-0)).toBe("0");
  });

  it("无法解析时显示占位,占位可自定义", () => {
    expect(formatNumber("")).toBe("—");
    expect(formatNumber("abc", { fallback: "" })).toBe("");
  });

  it("按 locale 输出", () => {
    expect(formatNumber(1234.5, { locale: "de-DE", decimals: 1 })).toBe("1.234,5");
  });
});

describe("formatMoney", () => {
  it("默认两位小数,无货币符号", () => {
    expect(formatMoney("1234567")).toBe("1,234,567.00");
  });

  it("中文紧凑用 万 / 亿", () => {
    expect(formatMoney("1234567", { compact: true })).toBe("123.46万");
    expect(formatMoney(234_567_890, { compact: true })).toBe("2.35亿");
    expect(formatMoney(-12_340, { compact: true })).toBe(`${MINUS_SIGN}1.23万`);
  });

  it("舍入后进位到更大的单位,不出现 10000.00万", () => {
    expect(formatMoney(99_999_999, { compact: true })).toBe("1.00亿");
  });

  it("紧凑只在单位精度上舍入一次(不先按元舍再按万舍);完整值照常按元舍", () => {
    expect(formatMoney(10_049.995, { compact: true })).toBe("1.00万");
    expect(formatMoney(-10_049.995, { compact: true })).toBe(`${MINUS_SIGN}1.00万`);
    expect(formatMoney(10_049.995)).toBe("10,050.00");
    expect(formatMoney(9_999.995, { compact: true })).toBe("1.00万");
  });

  it("不足最小单位时按普通金额显示", () => {
    expect(formatMoney(1234, { compact: true })).toBe("1,234.00");
    // 不足一万不因舍入进位成「1万」
    expect(formatMoney(8500, { compact: true, decimals: 0 })).toBe("8,500");
    expect(formatMoney(9999.6, { compact: true, decimals: 0, locale: "en" })).toBe("10K");
  });

  it("英文紧凑用 K / M / B", () => {
    expect(formatMoney(1_234_567, { compact: true, locale: "en-US" })).toBe("1.23M");
    expect(formatMoney(4_500, { compact: true, locale: "en-US", decimals: 1 })).toBe("4.5K");
    expect(formatMoney(2_000_000_000, { compact: true, locale: "en-US" })).toBe("2.00B");
  });

  it("带货币时用窄符号,负号在符号前", () => {
    expect(formatMoney(-1234.5, { currency: "CNY" })).toBe(`${MINUS_SIGN}¥1,234.50`);
    expect(formatMoney("1234.5", { currency: "USD", locale: "en-US" })).toBe("$1,234.50");
  });

  it("紧凑 + 货币:符号套在紧凑数字外", () => {
    expect(formatMoney(1_234_567, { compact: true, currency: "CNY" })).toBe("¥123.46万");
    expect(formatMoney(1_234_567, { compact: true, currency: "USD", locale: "en-US" })).toBe("$1.23M");
  });
});

describe("formatReadableMoney", () => {
  it("不足 1万 没有提示", () => {
    expect(formatReadableMoney(9_999.99)).toBeNull();
    expect(formatReadableMoney(0)).toBeNull();
    expect(formatReadableMoney(10_000)).toBe("1万");
  });

  it("1万–100万 用万,至多 1 位小数并去掉末尾 0", () => {
    expect(formatReadableMoney(125_000)).toBe("12.5万");
    expect(formatReadableMoney(120_000)).toBe("12万");
    expect(formatReadableMoney("123456")).toBe("≈12.3万");
    expect(formatReadableMoney(999_999.99)).toBe("≈100万");
    expect(formatReadableMoney(999_960)).toBe("≈100万");
    // 各档从原值一次舍入:99.94万 按 1 位小数仍在本档,不按整万进成 100万
    expect(formatReadableMoney(999_400)).toBe("≈99.9万");
    expect(formatReadableMoney(999_950)).toBe("≈100万");
    expect(formatReadableMoney(9_999.995)).toBe("1万");
  });

  it("100万–1亿 取整万并带千分位", () => {
    expect(formatReadableMoney(11_000_000)).toBe("1,100万");
    expect(formatReadableMoney(11_234_567)).toBe("≈1,123万");
    expect(formatReadableMoney(99_999_999)).toBe("≈1亿");
    expect(formatReadableMoney(99_995_000)).toBe("≈1亿");
  });

  it("1亿以上用亿,至多 2 位小数", () => {
    expect(formatReadableMoney(1e8)).toBe("1亿");
    expect(formatReadableMoney(123_456_789)).toBe("≈1.23亿");
    expect(formatReadableMoney(200_000_000)).toBe("2亿");
  });

  it("按分比较是否相等;负号在「≈」后", () => {
    expect(formatReadableMoney(125_000.004)).toBe("12.5万");
    expect(formatReadableMoney(125_000.01)).toBe("≈12.5万");
    expect(formatReadableMoney(-11_234_567)).toBe(`≈${MINUS_SIGN}1,123万`);
    expect(formatReadableMoney(-120_000)).toBe(`${MINUS_SIGN}12万`);
  });

  it("无法解析或非中文环境返回 null", () => {
    expect(formatReadableMoney(null)).toBeNull();
    expect(formatReadableMoney("abc")).toBeNull();
    expect(formatReadableMoney(123_456, { locale: "en-US" })).toBeNull();
  });

  it("primary=true 按主值精度(万至多 1 位小数不补 .0、亿 2 位、默认无≈);次要提示保留旧精度与 99,995,000 进位", () => {
    expect(formatReadableMoney(123_456_789.5, { primary: true })).toBe("1.23亿");
    expect(formatReadableMoney(123_456_789.5, { primary: true, currency: "CNY" })).toBe("¥1.23亿");
    expect(formatReadableMoney(-123_456_789.5, { primary: true, currency: "CNY" })).toBe(`${MINUS_SIGN}¥1.23亿`);
    expect(formatReadableMoney(12_345_000, { primary: true })).toBe("1,234.5万");
    expect(formatReadableMoney(12_340_000, { primary: true })).toBe("1,234万");
    expect(formatReadableMoney(99_995_000)).toBe("≈1亿");
    expect(formatReadableMoney(99_999_500, { primary: true })).toBe("1亿");
  });
});

describe("formatQuantity", () => {
  it("只写有效小数,不补 0;超出最多位数的四舍五入", () => {
    expect(formatQuantity("12.5", { unit: "吨" })).toBe("12.5 吨");
    expect(formatQuantity(1234)).toBe("1,234");
    expect(formatQuantity("32000.000", { unit: "千克" })).toBe("32,000 千克");
    expect(formatQuantity("12345.6749", { decimals: 2 })).toBe("12,345.67");
    expect(formatQuantity("12.500", { unit: "kg" })).toBe("12.5 kg");
  });

  it("无法解析时不拼接单位", () => {
    expect(formatQuantity("", { unit: "吨" })).toBe("—");
  });
});

describe("formatPercent", () => {
  it("输入是比值,默认一位小数", () => {
    expect(formatPercent(0.1234)).toBe("12.3%");
    expect(formatPercent("0.5", { decimals: 0 })).toBe("50%");
  });

  it("负数用真减号;signed 时正数带 +,0 不带符号", () => {
    expect(formatPercent(-0.03)).toBe(`${MINUS_SIGN}3.0%`);
    expect(formatPercent(0.052, { signed: true })).toBe("+5.2%");
    expect(formatPercent(0.0004, { signed: true })).toBe("0.0%");
    expect(formatPercent(-0.0004, { signed: true })).toBe("0.0%");
  });
});

describe("clampDecimals", () => {
  it("收进 0–20 的整数,非有限值按 0", () => {
    expect(clampDecimals(-1)).toBe(0);
    expect(clampDecimals(2.7)).toBe(2);
    expect(clampDecimals(99)).toBe(20);
    expect(clampDecimals(Number.NaN)).toBe(0);
  });

  it("各格式化函数遇到越界小数位不抛错", () => {
    expect(formatNumber(1.5, { decimals: -1 })).toBe("2");
    expect(formatMoney(1.5, { decimals: -2 })).toBe("2");
    expect(formatQuantity(1.5, { decimals: -3 })).toBe("2");
    expect(formatPercent(0.123, { decimals: -1 })).toBe("12%");
    expect(() => formatNumber(1, { decimals: 50 })).not.toThrow();
    expect(inferDecimals(1.5, -1)).toBe(0);
  });
});

describe("inferDecimals", () => {
  it("沿用目标值的小数位,最多 max 位", () => {
    expect(inferDecimals(12)).toBe(0);
    expect(inferDecimals(1.5)).toBe(1);
    expect(inferDecimals(1.23456)).toBe(2);
    expect(inferDecimals(1.23456, 3)).toBe(3);
  });
});

describe("十进制四舍五入(不按二进制近似值舍)", () => {
  it("半数一律进位:字符串与数字输入同一结果", () => {
    expect(formatNumber("1.005", { decimals: 2 })).toBe("1.01");
    expect(formatNumber(1.005, { decimals: 2 })).toBe("1.01");
    expect(formatNumber("2.675", { decimals: 2 })).toBe("2.68");
    expect(formatNumber(2.675, { decimals: 2 })).toBe("2.68");
    expect(formatNumber(1.2345, { decimals: 3 })).toBe("1.235");
    expect(formatNumber(-1.005, { decimals: 2 })).toBe(`${MINUS_SIGN}1.01`);
    expect(formatNumber("0.995", { maxDecimals: 2 })).toBe("1");
  });

  it("金额 / 数量 / 百分比 / 紧凑单位走同一套", () => {
    expect(formatMoney("1.005")).toBe("1.01");
    expect(formatMoney(2.675, { currency: "CNY" })).toBe("¥2.68");
    expect(formatMoney("12345", { compact: true })).toBe("1.23万");
    expect(formatMoney("12355", { compact: true })).toBe("1.24万");
    expect(formatMoney(1234.5, { decimals: 0 })).toBe("1,235");
    expect(formatQuantity("1.2345", { unit: "吨" })).toBe("1.235\u00a0吨");
    expect(formatPercent(0.012345, { decimals: 2 })).toBe("1.23%");
    expect(formatPercent(0.01005, { decimals: 2 })).toBe("1.01%");
    expect(formatPercent(0.29)).toBe("29.0%");
  });

  it("舍入成 0 的负数仍显示 0;极小 / 极大值与指数写法", () => {
    expect(formatNumber(-0.001, { decimals: 2 })).toBe("0.00");
    expect(formatNumber(-0)).toBe("0");
    expect(formatNumber(1e-7, { decimals: 2 })).toBe("0.00");
    expect(formatNumber(5e-3, { decimals: 2 })).toBe("0.01");
    expect(formatNumber("1.5e3", { decimals: 0 })).toBe("1,500");
    expect(formatNumber(1e21, { decimals: 0 })).toBe("1,000,000,000,000,000,000,000");
    expect(inferDecimals(1.005)).toBe(2);
  });
});

describe("number formatter cache", () => {
  it("相同的语言 / 小数位 / 样式只建一次 Intl.NumberFormat,不同组合各自独立", () => {
    const create = vi.spyOn(Intl, "NumberFormat");
    try {
      formatNumber(1234.5, { decimals: 7, locale: "en-US" });
      const built = create.mock.calls.length;
      expect(formatNumber(1234.5, { decimals: 7, locale: "en-US" })).toBe("1,234.5000000");
      expect(create.mock.calls.length).toBe(built);
      expect(formatNumber(1234.5, { decimals: 6, locale: "en-US" })).toBe("1,234.500000");
      expect(formatNumber(1234.5, { decimals: 7, locale: "de-DE" })).toBe("1.234,5000000");
      expect(create.mock.calls.length).toBe(built + 2);
    } finally {
      create.mockRestore();
    }
  });
});

describe("formatReadableWeight", () => {
  const kg = (value: Parameters<typeof formatReadableWeight>[0], locale?: string) => formatReadableWeight(value, { from: "kg", locale });
  const ton = (value: Parameters<typeof formatReadableWeight>[0]) => formatReadableWeight(value, { from: "t" });

  it("千克:不足 1 吨没有提示,恰好 1 吨不加「≈」", () => {
    expect(kg(0)).toBeNull();
    expect(kg(999.99)).toBeNull();
    expect(kg(1_000)).toBe("1 吨");
    expect(kg("1000.000")).toBe("1 吨");
  });

  it("1–100 吨:吨,至多 2 位小数并去掉末尾 0", () => {
    expect(kg(12_345)).toBe("≈ 12.35 吨");
    expect(kg(12_340)).toBe("12.34 吨");
    expect(kg(12_300)).toBe("12.3 吨");
    expect(kg(12_000)).toBe("12 吨");
    expect(kg(99_994)).toBe("≈ 99.99 吨");
  });

  it("100 吨–1 万吨:取整吨并带千分位", () => {
    // 99,999 kg 按 2 位小数是 100 吨,进下一档
    expect(kg(99_999)).toBe("≈ 100 吨");
    expect(kg(100_000)).toBe("100 吨");
    expect(kg(1_234_400)).toBe("≈ 1,234 吨");
    expect(kg(1_234_000)).toBe("1,234 吨");
  });

  it("1 万吨以上:万吨,至多 2 位小数", () => {
    expect(kg(9_999_999)).toBe("≈ 1 万吨");
    expect(kg(10_000_000)).toBe("1 万吨");
    expect(kg(12_345_000)).toBe("≈ 1.23 万吨");
    expect(kg(25_000_000)).toBe("2.5 万吨");
  });

  it("已是吨:只在 1 万吨起提示", () => {
    expect(ton(9_999)).toBeNull();
    expect(ton(25.5)).toBeNull();
    expect(ton(10_000)).toBe("1 万吨");
    expect(ton(12_345)).toBe("≈ 1.23 万吨");
    expect(ton("25000")).toBe("2.5 万吨");
    expect(ton(9_999.9996)).toBe("1 万吨");
  });

  it("负数按绝对值分档,负号在「≈」后", () => {
    expect(kg(-1_000)).toBe(`${MINUS_SIGN}1 吨`);
    expect(kg(-12_345)).toBe(`≈ ${MINUS_SIGN}12.35 吨`);
    expect(kg(-500)).toBeNull();
    expect(ton(-12_345)).toBe(`≈ ${MINUS_SIGN}1.23 万吨`);
  });

  it("无法解析或非中文环境没有提示", () => {
    expect(kg(null)).toBeNull();
    expect(kg(undefined)).toBeNull();
    expect(kg("abc")).toBeNull();
    expect(kg(12_345, "en")).toBeNull();
    expect(kg(12_345, "en-US")).toBeNull();
    expect(kg(12_345, "zh-CN")).toBe("≈ 12.35 吨");
  });

  it("primary=true 按主值精度(≥1吨至多 2 位小数、默认无≈);次要提示保留旧精度", () => {
    expect(formatReadableWeight(12_345, { from: "kg", primary: true })).toBe("12.35 吨");
    expect(formatReadableWeight(1_234_567.89, { from: "kg", primary: true })).toBe("1,234.57 吨");
    expect(formatReadableWeight(1_234_567.89, { from: "kg" })).toBe("≈ 1,235 吨");
    expect(formatReadableWeight(-12_345, { from: "kg", primary: true })).toBe(`${MINUS_SIGN}12.35 吨`);
  });
});
