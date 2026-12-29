/**
 * 时间线每个条目每次渲染都会取日期键与时分:formatter 按时区缓存,结果不变。
 */
import { describe, expect, it, vi } from "vitest";

import { dayKey, formatTimeIn } from "./timeline-parts";

describe("timeline formatters", () => {
  it("日期键 / 时分按时区取值", () => {
    expect(dayKey("2026-10-15T20:30:00Z", "Asia/Shanghai")).toBe("2026-10-16");
    expect(dayKey("2026-10-15T20:30:00Z", "America/New_York")).toBe("2026-10-15");
    expect(formatTimeIn("2026-10-15T20:30:00Z", "Asia/Shanghai")).toBe("04:30");
    expect(dayKey("not-a-date")).toBe("");
  });

  it("同一时区重复调用不再新建 Intl.DateTimeFormat", () => {
    dayKey("2026-10-15T20:30:00Z", "Asia/Tokyo");
    formatTimeIn("2026-10-15T20:30:00Z", "Asia/Tokyo");
    const create = vi.spyOn(Intl, "DateTimeFormat");
    try {
      dayKey("2026-10-16T01:00:00Z", "Asia/Tokyo");
      formatTimeIn("2026-10-16T01:00:00Z", "Asia/Tokyo");
      expect(create).not.toHaveBeenCalled();
    } finally {
      create.mockRestore();
    }
  });
});
