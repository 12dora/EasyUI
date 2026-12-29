import { describe, expect, it } from "vitest";

import { createAppClock } from "./clock-core";
import {
  DATE_PRESET_IDS,
  datePresetRange,
  formatDate,
  formatDateLabel,
  formatDateTime,
  formatMonth,
  formatTime,
  toInstant,
  type DatePresetId,
} from "./format-date";

const INSTANT = "2026-10-16T17:30:09Z"; // 北京时间 2026-10-17 01:30:09

describe("formatDate / formatDateTime / formatTime / formatMonth", () => {
  it("formats an absolute instant in the Shanghai zone by default", () => {
    expect(formatDate(INSTANT)).toBe("2026-10-17");
    expect(formatDateTime(INSTANT)).toBe("2026-10-17 01:30");
    expect(formatDateTime(INSTANT, { seconds: true })).toBe("2026-10-17 01:30:09");
    expect(formatTime(INSTANT)).toBe("01:30");
    expect(formatTime(INSTANT, { seconds: true })).toBe("01:30:09");
    expect(formatMonth(INSTANT)).toBe("2026-10");
  });

  it("honours the timeZone option, including DST zones", () => {
    expect(formatDateTime(INSTANT, { timeZone: "America/New_York" })).toBe("2026-10-16 13:30");
    expect(formatDateTime("2026-12-31T17:30:00Z", { timeZone: "America/New_York" })).toBe("2026-12-31 12:30");
    expect(formatDate(INSTANT, { timeZone: "UTC" })).toBe("2026-10-16");
  });

  it("never shifts a date-only string, whatever the zone", () => {
    for (const timeZone of ["Asia/Shanghai", "UTC", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
      expect(formatDate("2026-10-17", { timeZone })).toBe("2026-10-17");
      expect(formatMonth("2026-10-17", { timeZone })).toBe("2026-10");
    }
  });

  it("treats a naive date-time as wall time in the zone", () => {
    expect(formatDateTime("2026-10-17T14:05")).toBe("2026-10-17 14:05");
    expect(formatDateTime("2026-10-17 14:05:09", { timeZone: "America/New_York", seconds: true })).toBe("2026-10-17 14:05:09");
    expect(formatTime("2026-10-17T23:59:59", { timeZone: "Pacific/Kiritimati" })).toBe("23:59");
  });

  it("treats Z and offsets as absolute instants", () => {
    expect(formatDateTime("2026-10-17T14:05:09+08:00", { seconds: true })).toBe("2026-10-17 14:05:09");
    expect(formatDateTime("2026-10-17T14:05:09+0800", { seconds: true })).toBe("2026-10-17 14:05:09");
    expect(formatDateTime("2026-10-17 14:05:09+08", { seconds: true })).toBe("2026-10-17 14:05:09");
    expect(formatDateTime("2026-10-17T14:05:09+08:00", { timeZone: "UTC" })).toBe("2026-10-17 06:05");
    expect(formatDateTime("2026-10-17T14:05:09.250Z", { timeZone: "UTC" })).toBe("2026-10-17 14:05");
  });

  it("accepts Date and epoch milliseconds", () => {
    const ms = Date.UTC(2026, 9, 16, 17, 30, 9);
    expect(formatDateTime(ms)).toBe("2026-10-17 01:30");
    expect(formatDateTime(new Date(ms))).toBe("2026-10-17 01:30");
  });

  it("returns the fallback for invalid input", () => {
    const bad = [null, undefined, "", "   ", "not a date", "10/17/2026", "2026-02-30", "2026-10-17T25:00", "2026-02-30T10:00Z", "2026-10-17T24:00Z", "2026-13-01T10:00:00+08:00", "2026-10-17T10:60:00Z", Number.NaN, Number.POSITIVE_INFINITY, new Date(Number.NaN)];
    for (const value of bad) {
      expect(formatDate(value)).toBe("—");
      expect(formatDateTime(value)).toBe("—");
      expect(formatTime(value)).toBe("—");
      expect(formatMonth(value)).toBe("—");
      expect(formatDateLabel(value)).toBe("—");
    }
    expect(formatDate(null, { fallback: "N/A" })).toBe("N/A");
    expect(formatDate("", { fallback: "" })).toBe("");
  });

  it("survives a misspelled zone", () => {
    expect(formatDateTime(INSTANT, { timeZone: "Asia/Shangha" })).toBe("2026-10-17 01:30");
  });
});

describe("toInstant", () => {
  it("resolves wall-time strings in the zone", () => {
    expect(toInstant("2026-10-17T14:05")?.toISOString()).toBe("2026-10-17T06:05:00.000Z");
    expect(toInstant("2026-10-17T14:05", "America/New_York")?.toISOString()).toBe("2026-10-17T18:05:00.000Z");
    expect(toInstant("2026-01-17T14:05", "America/New_York")?.toISOString()).toBe("2026-01-17T19:05:00.000Z");
    expect(toInstant("2026-10-17")?.toISOString()).toBe("2026-10-16T16:00:00.000Z");
  });

  it("keeps absolute values and rejects the rest", () => {
    expect(toInstant("2026-10-17T14:05:00Z")?.toISOString()).toBe("2026-10-17T14:05:00.000Z");
    expect(toInstant(0)?.toISOString()).toBe("1970-01-01T00:00:00.000Z");
    const original = new Date("2026-10-17T14:05:00Z");
    expect(toInstant(original)).not.toBe(original);
    expect(toInstant("garbage")).toBeNull();
    expect(toInstant(undefined)).toBeNull();
  });
});

describe("formatDateLabel", () => {
  const clock = createAppClock({ fixedDate: "2026-10-17" });

  it("omits the year in the current year (auto)", () => {
    expect(formatDateLabel("2026-03-05", { clock })).toBe("3月5日");
    expect(formatDateLabel("2026-10-17", { clock, locale: "en" })).toBe("Oct 17");
  });

  it("adds the year for another year", () => {
    expect(formatDateLabel("2025-10-17", { clock })).toBe("2025年10月17日");
    expect(formatDateLabel("2025-10-17", { clock, locale: "en" })).toBe("Oct 17, 2025");
  });

  it("supports always / never and normalises the locale", () => {
    expect(formatDateLabel("2026-10-17", { clock, year: "always" })).toBe("2026年10月17日");
    expect(formatDateLabel("2025-10-17", { clock, year: "never", locale: "zh_CN" })).toBe("10月17日");
    expect(formatDateLabel("2025-10-17", { clock, year: "always", locale: "en-US" })).toBe("Oct 17, 2025");
  });

  it("compares against the clock's year, not the real one", () => {
    const next = createAppClock({ fixedDate: "2027-01-02" });
    expect(formatDateLabel("2026-10-17", { clock: next })).toBe("2026年10月17日");
  });

  it("accepts currentYear and decides the year in the value's time zone", () => {
    expect(formatDateLabel("2026-03-05", { currentYear: 2025 })).toBe("2026年3月5日");
    expect(formatDateLabel("2026-03-05", { currentYear: 2026 })).toBe("3月5日");
    // 此刻 UTC 2026-12-31 20:00 = 北京时间 2027-01-01 04:00
    const newYear = createAppClock({ now: () => new Date("2026-12-31T20:00:00Z") });
    expect(formatDateLabel("2026-06-01", { clock: newYear, timeZone: "UTC" })).toBe("6月1日");
    expect(formatDateLabel("2026-06-01", { clock: newYear, timeZone: "Asia/Shanghai" })).toBe("2026年6月1日");
  });

  it("converts instants in the zone and leaves date-only strings alone", () => {
    expect(formatDateLabel("2026-10-17T20:00:00Z", { clock })).toBe("10月18日");
    expect(formatDateLabel("2026-10-17T20:00:00Z", { clock, timeZone: "UTC" })).toBe("10月17日");
    expect(formatDateLabel("2026-10-17", { clock, timeZone: "Pacific/Pago_Pago" })).toBe("10月17日");
  });
});

function range(id: DatePresetId, today: string) {
  return datePresetRange(id, createAppClock({ fixedDate: today }));
}

describe("datePresetRange", () => {
  it("covers every preset id", () => {
    expect(DATE_PRESET_IDS).toHaveLength(13);
    for (const id of DATE_PRESET_IDS) {
      const { from, to } = range(id, "2026-10-17");
      expect(from <= to).toBe(true);
    }
  });

  it("returns day-based presets", () => {
    expect(range("today", "2026-10-17")).toEqual({ from: "2026-10-17", to: "2026-10-17" });
    expect(range("yesterday", "2026-10-17")).toEqual({ from: "2026-10-16", to: "2026-10-16" });
    expect(range("last7Days", "2026-10-17")).toEqual({ from: "2026-10-11", to: "2026-10-17" });
    expect(range("last30Days", "2026-10-17")).toEqual({ from: "2026-09-18", to: "2026-10-17" });
  });

  it("returns Monday–Sunday weeks (Saturday today)", () => {
    expect(range("thisWeek", "2026-10-17")).toEqual({ from: "2026-10-12", to: "2026-10-18" });
    expect(range("lastWeek", "2026-10-17")).toEqual({ from: "2026-10-05", to: "2026-10-11" });
  });

  it("handles Monday and Sunday boundaries", () => {
    expect(range("thisWeek", "2026-10-12")).toEqual({ from: "2026-10-12", to: "2026-10-18" });
    expect(range("thisWeek", "2026-10-18")).toEqual({ from: "2026-10-12", to: "2026-10-18" });
  });

  it("crosses the year boundary (Thursday 2026-01-01)", () => {
    expect(range("yesterday", "2026-01-01")).toEqual({ from: "2025-12-31", to: "2025-12-31" });
    expect(range("last7Days", "2026-01-01")).toEqual({ from: "2025-12-26", to: "2026-01-01" });
    expect(range("last30Days", "2026-01-01")).toEqual({ from: "2025-12-03", to: "2026-01-01" });
    expect(range("thisWeek", "2026-01-01")).toEqual({ from: "2025-12-29", to: "2026-01-04" });
    expect(range("lastWeek", "2026-01-01")).toEqual({ from: "2025-12-22", to: "2025-12-28" });
    expect(range("thisMonth", "2026-01-01")).toEqual({ from: "2026-01-01", to: "2026-01-31" });
    expect(range("lastMonth", "2026-01-01")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
    expect(range("thisQuarter", "2026-01-01")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(range("thisYear", "2026-01-01")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("handles month lengths, leap years and calendar quarters", () => {
    expect(range("thisMonth", "2026-02-15")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(range("lastMonth", "2024-03-15")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(range("thisQuarter", "2026-05-31")).toEqual({ from: "2026-04-01", to: "2026-06-30" });
    expect(range("thisQuarter", "2026-09-30")).toEqual({ from: "2026-07-01", to: "2026-09-30" });
    expect(range("thisQuarter", "2026-10-17")).toEqual({ from: "2026-10-01", to: "2026-12-31" });
    expect(range("thisYear", "2026-12-31")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("returns the previous full calendar quarter and year", () => {
    expect(range("lastQuarter", "2026-10-17")).toEqual({ from: "2026-07-01", to: "2026-09-30" });
    expect(range("lastQuarter", "2026-04-01")).toEqual({ from: "2026-01-01", to: "2026-03-31" });
    expect(range("lastQuarter", "2026-03-31")).toEqual({ from: "2025-10-01", to: "2025-12-31" });
    expect(range("lastQuarter", "2026-01-01")).toEqual({ from: "2025-10-01", to: "2025-12-31" });
    expect(range("lastYear", "2026-10-17")).toEqual({ from: "2025-01-01", to: "2025-12-31" });
    expect(range("lastYear", "2026-01-01")).toEqual({ from: "2025-01-01", to: "2025-12-31" });
  });

  it("last12Months = 12 calendar months ending with this month, up to today", () => {
    expect(range("last12Months", "2026-10-17")).toEqual({ from: "2025-11-01", to: "2026-10-17" });
    expect(range("last12Months", "2026-01-01")).toEqual({ from: "2025-02-01", to: "2026-01-01" });
    expect(range("last12Months", "2026-12-31")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(range("last12Months", "2024-02-29")).toEqual({ from: "2023-03-01", to: "2024-02-29" });
  });

  it("uses the clock's zone for 'today'", () => {
    const utcLate = () => new Date("2026-10-16T17:30:00Z");
    expect(datePresetRange("today", createAppClock({ now: utcLate })).from).toBe("2026-10-17");
    expect(datePresetRange("today", createAppClock({ now: utcLate, timeZone: "UTC" })).from).toBe("2026-10-16");
  });
});
