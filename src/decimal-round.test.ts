/**
 * 十进制四舍五入:表格、金额、图表刻度、滑块数字框共用的唯一入口。按二进制近似值舍(`toFixed` / `Math.round(x*100)`)
 * 会把 1.005 舍成 1.00,界面不报错只悄悄少一分钱,所以逐条钉住;且不能依赖 BigInt(iOS 13 WebView 没有)。
 */
import { afterEach, describe, expect, it } from "vitest";

import { roundDecimal } from "./decimal-round";

describe("roundDecimal", () => {
  const original = globalThis.BigInt;
  afterEach(() => {
    globalThis.BigInt = original;
  });

  it("半数远离 0 进位,按十进制写法而不是二进制近似值", () => {
    expect(roundDecimal(1.005, 2)).toBe(1.01);
    expect(roundDecimal(2.675, 2)).toBe(2.68);
    expect(roundDecimal(1.2345, 3)).toBe(1.235);
    expect(roundDecimal(-1.005, 2)).toBe(-1.01);
    expect(roundDecimal(1.004, 2)).toBe(1);
  });

  it("连续进位与位数不足", () => {
    expect(roundDecimal(0.995, 2)).toBe(1);
    expect(roundDecimal(9.995, 2)).toBe(10);
    expect(roundDecimal(999.5, 0)).toBe(1000);
    expect(roundDecimal(0.005, 2)).toBe(0.01);
    expect(roundDecimal(0.004, 2)).toBe(0);
    expect(roundDecimal(1.5, 4)).toBe(1.5);
  });

  it("shift 在十进制上移位(百分数 / 万 / 亿)", () => {
    expect(roundDecimal(0.01005, 2, 2)).toBe(1.01);
    expect(roundDecimal(12345, 2, -4)).toBe(1.23);
    expect(roundDecimal(12355, 2, -4)).toBe(1.24);
    expect(roundDecimal(150_000_000, 1, -8)).toBe(1.5);
  });

  it("指数写法、极值、0 与负零、非有限值", () => {
    expect(roundDecimal(1e-7, 2)).toBe(0);
    expect(roundDecimal(5e-7, 6)).toBe(0.000001);
    expect(roundDecimal(1e21, 0)).toBe(1e21);
    expect(Object.is(roundDecimal(-0, 2), 0)).toBe(true);
    expect(Object.is(roundDecimal(-0.001, 2), 0)).toBe(true);
    expect(roundDecimal(Number.NaN, 2)).toBeNaN();
    expect(roundDecimal(Number.POSITIVE_INFINITY, 2)).toBe(Number.POSITIVE_INFINITY);
  });

  it("不依赖 BigInt", () => {
    (globalThis as { BigInt?: unknown }).BigInt = undefined;
    expect(roundDecimal(2.675, 2)).toBe(2.68);
    expect(roundDecimal(0.995, 2)).toBe(1);
  });
});
