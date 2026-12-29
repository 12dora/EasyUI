/**
 * 约数时长:剩余时间 / 预计耗时只给一个取整单位,进位跨单位时换大单位,从不显示原始秒数。
 */
import { describe, expect, it } from "vitest";

import { durationParts, formatApproxDuration, formatDuration } from "./format";

const plain = (value: string) => value.replace(/ /g, " ");

describe("formatApproxDuration", () => {
  it("中文:不到 1 分钟 / 分钟 / 小时 / 天", () => {
    expect(plain(formatApproxDuration(10))).toBe("不到 1 分钟");
    expect(plain(formatApproxDuration(45))).toBe("约 1 分钟");
    expect(plain(formatApproxDuration(25 * 60))).toBe("约 25 分钟");
    expect(plain(formatApproxDuration(3 * 3600 + 200))).toBe("约 3 小时");
    expect(plain(formatApproxDuration(2 * 86400))).toBe("约 2 天");
    expect(plain(formatApproxDuration(400 * 86400))).toBe("约 400 天");
  });

  it("进位跨单位时换大单位", () => {
    expect(plain(formatApproxDuration(59.6 * 60))).toBe("约 1 小时");
    expect(plain(formatApproxDuration(23.6 * 3600))).toBe("约 1 天");
  });

  it("英文单复数", () => {
    expect(plain(formatApproxDuration(20, { locale: "en" }))).toBe("under a minute");
    expect(plain(formatApproxDuration(3600, { locale: "en-US" }))).toBe("about 1 hour");
    expect(plain(formatApproxDuration(3 * 86400, { locale: "en" }))).toBe("about 3 days");
  });

  it("数字与单位之间是不换行空格", () => {
    expect(formatApproxDuration(3 * 3600)).toBe("约 3 小时");
  });

  it("无效输入返回占位", () => {
    expect(formatApproxDuration(null)).toBe("—");
    expect(formatApproxDuration(-1)).toBe("—");
    expect(formatApproxDuration(Number.NaN, { fallback: "" })).toBe("");
  });
});

describe("durationParts", () => {
  it("不足 3570 秒取整分钟", () => {
    expect(durationParts(0)).toEqual({ value: 0, unit: "minute" });
    expect(durationParts(29)).toEqual({ value: 0, unit: "minute" });
    expect(durationParts(2700)).toEqual({ value: 45, unit: "minute" });
    expect(durationParts(3569)).toEqual({ value: 59, unit: "minute" });
  });

  it("3570 秒起按小时(1 位小数),不出现 60 分钟", () => {
    expect(durationParts(3570)).toEqual({ value: 1, unit: "hour" });
    expect(durationParts(3599)).toEqual({ value: 1, unit: "hour" });
    expect(durationParts(45_000)).toEqual({ value: 12.5, unit: "hour" });
    expect(durationParts(4_444_200)).toEqual({ value: 1234.5, unit: "hour" });
  });

  it("负数与非有限数按 0", () => {
    expect(durationParts(-5)).toEqual({ value: 0, unit: "minute" });
    expect(durationParts(Number.NaN)).toEqual({ value: 0, unit: "minute" });
  });
});

describe("formatDuration", () => {
  it("中文:分钟 / 小时,整数小时不写 .0", () => {
    expect(plain(formatDuration(2700))).toBe("45 分钟");
    expect(plain(formatDuration(45_000))).toBe("12.5 小时");
    expect(plain(formatDuration(3600))).toBe("1 小时");
    expect(plain(formatDuration(3580))).toBe("1 小时");
    expect(plain(formatDuration(0))).toBe("0 分钟");
  });

  it("英文单位", () => {
    expect(plain(formatDuration(2700, { locale: "en" }))).toBe("45 min");
    expect(plain(formatDuration(45_000, { locale: "en" }))).toBe("12.5 h");
  });

  it("大数带千分位", () => {
    expect(plain(formatDuration(4_444_200))).toBe("1,234.5 小时");
  });

  it("数字与单位之间是不换行空格", () => {
    expect(formatDuration(2700)).toBe("45\u00a0分钟");
  });

  it("无效输入返回占位,负数按 0", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(undefined)).toBe("—");
    expect(formatDuration(Number.NaN, { fallback: "n/a" })).toBe("n/a");
    expect(plain(formatDuration(-10))).toBe("0 分钟");
  });
});
