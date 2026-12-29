import { describe, expect, it } from "vitest";

import { createRecheckThrottle, createShellLoadOrder } from "./load-order";

describe("createRecheckThrottle", () => {
  it("间隔内不到期,过了间隔或清零后到期", () => {
    let now = 1000;
    const throttle = createRecheckThrottle(60_000, () => now);
    expect(throttle.due()).toBe(true);
    throttle.mark();
    now += 59_999;
    expect(throttle.due()).toBe(false);
    now += 1;
    expect(throttle.due()).toBe(true);
    throttle.mark();
    throttle.reset();
    expect(throttle.due()).toBe(true);
  });

  it("defer:到指定时刻前不到期,且不提前已有的到期时刻", () => {
    let now = 1000;
    const throttle = createRecheckThrottle(60_000, () => now);
    throttle.defer(31_000);
    expect(throttle.due()).toBe(false);
    now = 31_000;
    expect(throttle.due()).toBe(true);
    throttle.mark();
    throttle.defer(40_000);
    now = 90_999;
    expect(throttle.due()).toBe(false);
    now = 91_000;
    expect(throttle.due()).toBe(true);
  });

  it("间隔为 0:每次都到期", () => {
    const throttle = createRecheckThrottle(0, () => 5);
    throttle.mark();
    expect(throttle.due()).toBe(true);
  });
});

describe("createShellLoadOrder", () => {
  it("较旧的例行复查晚于较新的落地:不再写身份", () => {
    const order = createShellLoadOrder();
    const older = order.issue("routine");
    const newer = order.issue("routine");
    newer.apply();
    expect(older.fresh()).toBe(false);
    expect(newer.fresh()).toBe(true);
  });

  it("显式刷新之前发出的加载都让位;只有最近一次刷新算「最新刷新」", () => {
    const order = createShellLoadOrder();
    const routine = order.issue("routine");
    const first = order.issue("refresh");
    const second = order.issue("refresh");
    expect(routine.fresh()).toBe(false);
    expect(first.fresh()).toBe(false);
    expect(first.isLatestRefresh()).toBe(false);
    expect(second.isLatestRefresh()).toBe(true);
    expect(routine.isLatestRefresh()).toBe(false);
  });
});
