import { describe, expect, it } from "vitest";

import { addDays, APP_TIME_ZONE, createAppClock, isIsoDay, SYSTEM_CLOCK, zonedDay } from "./clock-core";

// 北京时间 2026-10-17 01:30:00.123(UTC 仍是前一天)
const REAL = () => new Date("2026-10-16T17:30:00.123Z");

describe("createAppClock", () => {
  it("defaults to the Shanghai zone and the real time", () => {
    const clock = createAppClock({ now: REAL });
    expect(clock.timeZone).toBe(APP_TIME_ZONE);
    expect(clock.fixedDate).toBeNull();
    expect(clock.now().toISOString()).toBe("2026-10-16T17:30:00.123Z");
    // 日历日按业务时区算,而不是 UTC
    expect(clock.today()).toBe("2026-10-17");
  });

  it("pins the calendar day but keeps the real wall time (zone boundary)", () => {
    const clock = createAppClock({ fixedDate: "2026-12-31", now: REAL });
    expect(clock.fixedDate).toBe("2026-12-31");
    expect(clock.today()).toBe("2026-12-31");
    // 墙上时间 01:30:00.123 保留,UTC 落在 12-30
    expect(clock.now().toISOString()).toBe("2026-12-30T17:30:00.123Z");
  });

  it("keeps the wall time in a DST-free zone", () => {
    const clock = createAppClock({ timeZone: "Asia/Tokyo", fixedDate: "2026-01-01", now: REAL });
    // 东京此刻 10-17 02:30 → 钉到 1 月 1 日 02:30 JST
    expect(clock.today()).toBe("2026-01-01");
    expect(clock.now().toISOString()).toBe("2025-12-31T17:30:00.123Z");
  });

  it("keeps the wall time across a DST switch (America/New_York)", () => {
    // 纽约此刻 10-16 13:30 EDT
    const winter = createAppClock({ timeZone: "America/New_York", fixedDate: "2026-12-31", now: REAL });
    expect(winter.now().toISOString()).toBe("2026-12-31T18:30:00.123Z");
    const summer = createAppClock({ timeZone: "America/New_York", fixedDate: "2026-07-01", now: REAL });
    expect(summer.now().toISOString()).toBe("2026-07-01T17:30:00.123Z");
    const afterSwitch = createAppClock({ timeZone: "America/New_York", fixedDate: "2026-03-08", now: REAL });
    expect(afterSwitch.now().toISOString()).toBe("2026-03-08T17:30:00.123Z");
    expect(winter.today()).toBe("2026-12-31");
  });

  it("stays on the pinned day when the wall time falls into the spring-forward gap", () => {
    // 纽约此刻 10-16 02:30 EDT;3 月 8 日 02:30 并不存在(02:00 直接跳到 03:00)
    const clock = createAppClock({ timeZone: "America/New_York", fixedDate: "2026-03-08", now: () => new Date("2026-10-16T06:30:00Z") });
    expect(clock.today()).toBe("2026-03-08");
    expect(zonedDay(clock.now(), "America/New_York")).toBe("2026-03-08");
  });

  it("follows a moving real clock", () => {
    let current = new Date("2026-10-16T17:30:00Z");
    const clock = createAppClock({ fixedDate: "2026-02-01", now: () => current });
    current = new Date("2026-10-16T17:45:10Z");
    expect(clock.now().toISOString()).toBe("2026-01-31T17:45:10.000Z");
  });

  it("rejects a fixedDate that is not a real calendar day", () => {
    expect(() => createAppClock({ fixedDate: "2026-02-30" })).toThrow(RangeError);
    expect(() => createAppClock({ fixedDate: "2026-1-1" })).toThrow(RangeError);
    expect(() => createAppClock({ fixedDate: "" })).toThrow(RangeError);
  });

  it("exposes anchor as null unless given", () => {
    expect(createAppClock({ now: REAL }).anchor).toBeNull();
    expect(createAppClock({ now: REAL, anchor: null }).anchor).toBeNull();
    expect(createAppClock({ now: REAL, anchor: "2026-10-16T10:32:00+08:00" }).anchor).toBe("2026-10-16T10:32:00+08:00");
  });

  it("falls back to the default zone for a misspelled zone", () => {
    expect(createAppClock({ timeZone: "Asia/Shangha" }).timeZone).toBe(APP_TIME_ZONE);
  });

  it("SYSTEM_CLOCK is a real-time Shanghai clock", () => {
    expect(SYSTEM_CLOCK.timeZone).toBe(APP_TIME_ZONE);
    expect(SYSTEM_CLOCK.fixedDate).toBeNull();
    expect(isIsoDay(SYSTEM_CLOCK.today())).toBe(true);
  });
});

describe("createAppClock anchor", () => {
  const ANCHOR = "2026-10-16T10:32:00+08:00";

  function movingClock(options: { anchor?: string | null; fixedDate?: string | null; timeZone?: string }) {
    const state = { current: new Date("2026-12-01T03:00:00Z") };
    const clock = createAppClock({ ...options, now: () => state.current });
    const advance = (ms: number) => {
      state.current = new Date(state.current.getTime() + ms);
    };
    return { clock, advance };
  }

  it("starts at the anchor and advances with the elapsed real time", () => {
    const { clock, advance } = movingClock({ anchor: ANCHOR });
    expect(clock.now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
    expect(clock.today()).toBe("2026-10-16");
    advance(90_000);
    expect(clock.now().toISOString()).toBe("2026-10-16T02:33:30.000Z");
  });

  it("measures elapsed time with the injected source, not a second Date.now()", () => {
    const state = { current: new Date("2000-01-01T00:00:00Z") };
    const clock = createAppClock({ anchor: ANCHOR, now: () => state.current });
    state.current = new Date("2000-01-01T00:05:00Z");
    expect(clock.now().toISOString()).toBe("2026-10-16T02:37:00.000Z");
  });

  it("reads an offset ISO as an absolute instant and ignores the zone", () => {
    const shanghai = createAppClock({ anchor: ANCHOR, now: REAL });
    const tokyo = createAppClock({ anchor: ANCHOR, timeZone: "Asia/Tokyo", now: REAL });
    expect(shanghai.now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
    expect(tokyo.now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
    expect(createAppClock({ anchor: "2026-10-16T02:32:00Z", now: REAL }).now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
  });

  it("reads a naive wall time or a date in the clock's zone", () => {
    expect(createAppClock({ anchor: "2026-10-16T10:32:00", now: REAL }).now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
    expect(createAppClock({ anchor: "2026-10-16 10:32", now: REAL }).now().toISOString()).toBe("2026-10-16T02:32:00.000Z");
    expect(createAppClock({ anchor: "2026-10-16T10:32:00", timeZone: "UTC", now: REAL }).now().toISOString()).toBe("2026-10-16T10:32:00.000Z");
    expect(createAppClock({ anchor: "2026-10-16", now: REAL }).now().toISOString()).toBe("2026-10-15T16:00:00.000Z");
  });

  it("lets the day roll over midnight when only the anchor is set", () => {
    const { clock, advance } = movingClock({ anchor: "2026-10-16T23:50:00+08:00" });
    expect(clock.today()).toBe("2026-10-16");
    advance(20 * 60_000);
    expect(clock.today()).toBe("2026-10-17");
    expect(clock.now().toISOString()).toBe("2026-10-16T16:10:00.000Z");
    expect(clock.fixedDate).toBeNull();
  });

  it("composes with fixedDate: elapsed from the anchor, then pinned to the day", () => {
    const { clock, advance } = movingClock({ anchor: "2026-10-16T23:50:00+08:00", fixedDate: "2026-10-16" });
    expect(clock.fixedDate).toBe("2026-10-16");
    expect(clock.now().toISOString()).toBe("2026-10-16T15:50:00.000Z");
    advance(20 * 60_000);
    // 墙上时刻跨午夜变成 00:10,但日历日仍钉在 10-16
    expect(clock.today()).toBe("2026-10-16");
    expect(clock.now().toISOString()).toBe("2026-10-15T16:10:00.000Z");
  });

  it("keeps fixedDate-only behaviour unchanged (wall time of the real clock)", () => {
    const { clock, advance } = movingClock({ fixedDate: "2026-10-16" });
    expect(clock.anchor).toBeNull();
    expect(clock.now().toISOString()).toBe("2026-10-16T03:00:00.000Z");
    advance(60_000);
    expect(clock.now().toISOString()).toBe("2026-10-16T03:01:00.000Z");
  });

  it("rejects an anchor that cannot be parsed", () => {
    expect(() => createAppClock({ anchor: "" })).toThrow(RangeError);
    expect(() => createAppClock({ anchor: "yesterday" })).toThrow(RangeError);
    expect(() => createAppClock({ anchor: "2026-02-30" })).toThrow(RangeError);
    expect(() => createAppClock({ anchor: "2026-13-01T10:00:00" })).toThrow(/Invalid anchor/);
    expect(() => createAppClock({ anchor: "2026-10-16T10:32:00+99:99" })).toThrow(RangeError);
  });
});

describe("zonedDay", () => {
  it("reads the calendar day in the given zone", () => {
    const instant = new Date("2026-10-16T17:30:00Z");
    expect(zonedDay(instant, "Asia/Shanghai")).toBe("2026-10-17");
    expect(zonedDay(instant, "UTC")).toBe("2026-10-16");
    expect(zonedDay(instant, "America/Los_Angeles")).toBe("2026-10-16");
    expect(zonedDay(instant, "Pacific/Kiritimati")).toBe("2026-10-17");
  });
});

describe("addDays", () => {
  it("rolls over months and years", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });

  it("handles zero and large offsets", () => {
    expect(addDays("2026-10-17", 0)).toBe("2026-10-17");
    expect(addDays("2026-01-01", 365)).toBe("2027-01-01");
    expect(addDays("2026-01-01", -365)).toBe("2025-01-01");
  });

  it("rejects an invalid day", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
    expect(() => addDays("nope", 1)).toThrow(RangeError);
  });
});

describe("isIsoDay", () => {
  it("accepts only real calendar days in YYYY-MM-DD", () => {
    expect(isIsoDay("2024-02-29")).toBe(true);
    expect(isIsoDay("2026-02-29")).toBe(false);
    expect(isIsoDay("2026-13-01")).toBe(false);
    expect(isIsoDay("2026-9-1")).toBe(false);
    expect(isIsoDay("2026-10-17T00:00")).toBe(false);
    expect(isIsoDay("")).toBe(false);
  });
});
