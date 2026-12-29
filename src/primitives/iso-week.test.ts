/**
 * 用户风险:周报按 ISO 周归档。跨年那几天算错周(12/31 归到下一年第 1 周、1/1 归到上一年
 * 第 53 周),周报就会挂到错的一周且不报错。
 */
import { describe, expect, it } from "vitest";

import { compareIsoWeek, isoWeekOf, isoWeekRange, shiftIsoWeek } from "./iso-week";

describe("isoWeekOf", () => {
  it("年中普通日期", () => {
    expect(isoWeekOf("2026-10-12")).toBe("2026-W42");
    expect(isoWeekOf("2026-10-18")).toBe("2026-W42");
    expect(isoWeekOf("2026-10-19")).toBe("2026-W43");
  });

  it("周四规则:跨年的那一周归属含周四的年份", () => {
    // 2026-12-31 是周四 → 该周属于 2026,且 2026 有 53 周。
    expect(isoWeekOf("2026-12-31")).toBe("2026-W53");
    expect(isoWeekOf("2027-01-01")).toBe("2026-W53");
    expect(isoWeekOf("2027-01-03")).toBe("2026-W53");
    expect(isoWeekOf("2027-01-04")).toBe("2027-W01");
    // 2024-12-30(周一)所在周的周四在 2025 → 2025-W01。
    expect(isoWeekOf("2024-12-30")).toBe("2025-W01");
    expect(isoWeekOf("2025-01-01")).toBe("2025-W01");
    // 2021-01-01(周五)属于 2020-W53。
    expect(isoWeekOf("2020-12-31")).toBe("2020-W53");
    expect(isoWeekOf("2021-01-03")).toBe("2020-W53");
    expect(isoWeekOf("2021-01-04")).toBe("2021-W01");
    expect(isoWeekOf("2023-01-01")).toBe("2022-W52");
  });

  it("非法输入抛错", () => {
    expect(() => isoWeekOf("2026/10/12")).toThrow();
  });
});

describe("isoWeekRange", () => {
  it("周一到周日", () => {
    expect(isoWeekRange("2026-W42")).toEqual({ start: "2026-10-12", end: "2026-10-18" });
    expect(isoWeekRange("2026-W01")).toEqual({ start: "2025-12-29", end: "2026-01-04" });
    expect(isoWeekRange("2026-W53")).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(isoWeekRange("2020-W53")).toEqual({ start: "2020-12-28", end: "2021-01-03" });
    expect(isoWeekRange("2025-W01")).toEqual({ start: "2024-12-30", end: "2025-01-05" });
  });

  it("非法周抛错", () => {
    expect(() => isoWeekRange("2026-42")).toThrow();
    expect(() => isoWeekRange("2026-W5")).toThrow();
    expect(() => isoWeekRange("2026-W00")).toThrow();
    expect(() => isoWeekRange("2026-W54")).toThrow();
  });
});

describe("shiftIsoWeek", () => {
  it("年内平移", () => {
    expect(shiftIsoWeek("2026-W42", 1)).toBe("2026-W43");
    expect(shiftIsoWeek("2026-W42", -2)).toBe("2026-W40");
    expect(shiftIsoWeek("2026-W42", 0)).toBe("2026-W42");
  });

  it("跨年:53 周年与 52 周年", () => {
    expect(shiftIsoWeek("2026-W52", 1)).toBe("2026-W53");
    expect(shiftIsoWeek("2026-W53", 1)).toBe("2027-W01");
    expect(shiftIsoWeek("2027-W01", -1)).toBe("2026-W53");
    expect(shiftIsoWeek("2025-W52", 1)).toBe("2026-W01");
    expect(shiftIsoWeek("2026-W01", -1)).toBe("2025-W52");
    expect(shiftIsoWeek("2020-W53", 1)).toBe("2021-W01");
    expect(shiftIsoWeek("2026-W42", 52)).toBe("2027-W41");
  });
});

describe("compareIsoWeek", () => {
  it("先比年再比周", () => {
    expect(compareIsoWeek("2026-W42", "2026-W42")).toBe(0);
    expect(compareIsoWeek("2026-W09", "2026-W10")).toBeLessThan(0);
    expect(compareIsoWeek("2026-W53", "2027-W01")).toBeLessThan(0);
    expect(compareIsoWeek("2027-W01", "2026-W53")).toBeGreaterThan(0);
  });
});
