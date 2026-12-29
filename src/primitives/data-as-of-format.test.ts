import { describe, expect, it, vi } from "vitest";
import { formatDataAsOf, parseDataTime, safeLocale, safeTimeZone } from "./data-as-of-format";

const LABELS = { at: (t: string) => `数据截至 ${t}` };
// 2026-10-16 14:00 北京时间
const NOW = new Date("2026-10-16T06:00:00Z");

describe("parseDataTime", () => {
  it("reads offset-less strings as wall time in the given zone", () => {
    expect(parseDataTime("2026-10-15 10:30", "Asia/Shanghai")?.toISOString()).toBe("2026-10-15T02:30:00.000Z");
    expect(parseDataTime("2026-10-15T10:30", "Asia/Shanghai")?.toISOString()).toBe("2026-10-15T02:30:00.000Z");
    expect(parseDataTime("2026-10-15", "Asia/Shanghai")?.toISOString()).toBe("2026-10-14T16:00:00.000Z");
    expect(parseDataTime("2026-10-15 10:30", "America/New_York")?.toISOString()).toBe("2026-10-15T14:30:00.000Z");
  });

  it("keeps strings with an offset and Date objects absolute", () => {
    expect(parseDataTime("2026-10-15T10:30:00Z", "Asia/Shanghai")?.toISOString()).toBe("2026-10-15T10:30:00.000Z");
    expect(parseDataTime("2026-10-15T10:30:00+08:00", "America/New_York")?.toISOString()).toBe("2026-10-15T02:30:00.000Z");
    const date = new Date("2026-10-15T10:30:00Z");
    expect(parseDataTime(date, "Asia/Shanghai")?.getTime()).toBe(date.getTime());
    expect(parseDataTime("2026-13-45 99:99", "Asia/Shanghai")).toBeNull();
  });
});

describe("formatDataAsOf wall time", () => {
  it("shows an offset-less string unchanged in its zone", () => {
    expect(formatDataAsOf({ at: "2026-10-15 10:30", labels: LABELS, now: NOW })).toEqual({ text: "数据截至 10月15日 10:30", title: "2026-10-15 10:30:00" });
    expect(formatDataAsOf({ at: "2026-10-15T10:30:00Z", labels: LABELS, now: NOW })?.title).toBe("2026-10-15 18:30:00");
  });
});

describe("safe Intl inputs", () => {
  it("normalises underscores and falls back on bad values", () => {
    expect(safeLocale("zh_CN")).toBe("zh-CN");
    expect(safeLocale("!!")).toBe("zh-CN");
    expect(safeLocale(undefined)).toBe("zh-CN");
    expect(safeTimeZone("Asia/Shangha")).toBe("Asia/Shanghai");
    expect(safeTimeZone("Europe/Berlin")).toBe("Europe/Berlin");
  });

  it("never throws on a bad zone or locale", () => {
    expect(formatDataAsOf({ at: "2026-10-15T10:30:00Z", labels: LABELS, now: NOW, timeZone: "Asia/Shangha", locale: "zh_CN" })?.text).toBe("数据截至 10月15日 18:30");
    expect(formatDataAsOf({ at: "2026-10-15T10:30:00Z", labels: { at: (t: string) => t }, now: NOW, locale: "en_US" })?.text).toBe("Oct 15 18:30");
  });
});

describe("formatDataAsOf formatter cache", () => {
  it("同一语言 / 时区 / 年份档位重复格式化不再新建 Intl.DateTimeFormat", () => {
    const options = { at: "2024-03-05 10:30", now: NOW, labels: LABELS, locale: "en", timeZone: "Asia/Tokyo" } as const;
    formatDataAsOf(options);
    const create = vi.spyOn(Intl, "DateTimeFormat");
    try {
      const first = formatDataAsOf(options);
      formatDataAsOf(options);
      expect(create).not.toHaveBeenCalled();
      expect(first?.text).toContain("Mar 5");
    } finally {
      create.mockRestore();
    }
  });
});
