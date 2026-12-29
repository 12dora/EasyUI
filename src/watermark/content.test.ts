/**
 * 用户风险:水印少一行(勾了账号却没出现)、多空行(工号为空时印出空白)、时间按浏览器时区印错,
 * 或工号末 4 位截错 —— 截图追溯时信息对不上人。
 */
import { describe, expect, it } from "vitest";

import { employeeTail, watermarkLines } from "./content";
import { DEFAULT_WATERMARK_SETTINGS, type WatermarkIdentity, type WatermarkSettings } from "./types";

const identity: WatermarkIdentity = { name: "王小明", username: "wangxm", employeeNumber: "ET-00123" };
// 2026-10-18 08:12:34Z = 北京时间 16:12
const NOW = Date.UTC(2026, 9, 18, 8, 12, 34);

function settings(patch: Partial<WatermarkSettings>): WatermarkSettings {
  return { ...DEFAULT_WATERMARK_SETTINGS, visibleEnabled: true, ...patch };
}

describe("watermarkLines", () => {
  it("缺省只有姓名一行", () => {
    expect(watermarkLines(settings({}), identity, NOW)).toEqual(["王小明"]);
  });

  it("全部勾上:姓名 → 账号 → 工号末 4 位 → 日期时间(业务时区)→ 自定义行", () => {
    const all = settings({ includeAccount: true, includeEmployeeTail: true, includeDatetime: true, customText: " 内部资料 " });
    expect(watermarkLines(all, identity, NOW)).toEqual(["王小明", "wangxm", "0123", "2026-10-18 16:12", "内部资料"]);
  });

  it("勾了但值为空的行跳过,不出空行", () => {
    const all = settings({ includeAccount: true, includeEmployeeTail: true });
    expect(watermarkLines(all, { name: "王小明", username: null, employeeNumber: "  " }, NOW)).toEqual(["王小明"]);
  });

  it("日期时间可换时区", () => {
    expect(watermarkLines(settings({ includeDatetime: true }), identity, NOW, { timeZone: "UTC" })).toEqual(["王小明", "2026-10-18 08:12"]);
  });
});

describe("employeeTail", () => {
  it("取末 4 位;不足 4 位取全部;空值为空串", () => {
    expect(employeeTail("ET-00123")).toBe("0123");
    expect(employeeTail("123")).toBe("123");
    expect(employeeTail(null)).toBe("");
  });
});
