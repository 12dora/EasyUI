// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "./enterprise/behavior-test-utils";
import { AppClockProvider, useAppClock, useNow, useNowMs } from "./clock";
import { createAppClock, SYSTEM_CLOCK, type AppClock } from "./clock-core";
import { RelativeTimestamp, relativeTime } from "./enterprise/relative-time";
import { DataAsOf } from "./primitives/data-as-of";
import { createFakeClock } from "./testing";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
});

let seen: AppClock | null = null;
function Probe() {
  seen = useAppClock();
  return <span data-test-id="p">{seen.today()}</span>;
}

function Ticker({ interval }: { interval?: number }) {
  return <span data-test-id="t">{useNow(interval).toISOString()}</span>;
}

describe("AppClockProvider / useAppClock", () => {
  it("defaults to SYSTEM_CLOCK without a provider", async () => {
    view = await mount(<Probe />);
    expect(seen).toBe(SYSTEM_CLOCK);
  });

  it("serves the provided clock to the subtree", async () => {
    const clock = createAppClock({ fixedDate: "2026-10-16" });
    view = await mount(
      <AppClockProvider clock={clock}>
        <Probe />
      </AppClockProvider>,
    );
    expect(seen).toBe(clock);
    expect(byTestId(view.host, "p").textContent).toBe("2026-10-16");
  });
});

describe("useNow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-16T17:30:00Z"));
  });

  it("re-renders every minute by default", async () => {
    view = await mount(<Ticker />);
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T17:30:00.000Z");
    await act(async () => vi.advanceTimersByTime(59_000));
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T17:30:00.000Z");
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T17:31:00.000Z");
  });

  it("keeps the same Date between ticks", async () => {
    const seenDates: Date[] = [];
    function Capture() {
      seenDates.push(useNow(1_000));
      return null;
    }
    view = await mount(<Capture />);
    await view.rerender(<Capture />);
    expect(seenDates[seenDates.length - 1]).toBe(seenDates[0]);
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(seenDates[seenDates.length - 1]).not.toBe(seenDates[0]);
  });

  it("honours a custom interval and the provided clock", async () => {
    const clock = createAppClock({ fixedDate: "2026-12-31" });
    view = await mount(
      <AppClockProvider clock={clock}>
        <Ticker interval={1_000} />
      </AppClockProvider>,
    );
    expect(byTestId(view.host, "t").textContent).toBe("2026-12-30T17:30:00.000Z");
    await act(async () => vi.advanceTimersByTime(2_000));
    expect(byTestId(view.host, "t").textContent).toBe("2026-12-30T17:30:02.000Z");
  });

  it("ticks from the anchor with the injected real-time source", async () => {
    const real = { current: new Date("2026-10-16T17:30:00Z") };
    const clock = createAppClock({ anchor: "2026-10-16T10:32:00+08:00", now: () => real.current });
    view = await mount(
      <AppClockProvider clock={clock}>
        <Ticker interval={1_000} />
      </AppClockProvider>,
    );
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T02:32:00.000Z");
    real.current = new Date("2026-10-16T17:31:00Z");
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T02:33:00.000Z");
  });

  it("clears the timer on unmount and skips non-positive intervals", async () => {
    const baseline = vi.getTimerCount();
    view = await mount(<Ticker />);
    expect(vi.getTimerCount()).toBe(baseline + 1);
    await view.unmount();
    expect(vi.getTimerCount()).toBe(baseline);
    view = await mount(<Ticker interval={0} />);
    expect(vi.getTimerCount()).toBe(baseline);
  });
});

const LABELS = { at: (t: string) => `数据截至 ${t}` };

describe("clock wiring", () => {
  it("DataAsOf takes now from the clock prop and lets an explicit now win", async () => {
    // 真实此刻是北京时间 10-17;时钟钉在 10-16 → 10-16 的数据算「当天」
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-16T17:30:00Z"));
    const clock = createAppClock({ fixedDate: "2026-10-16" });
    view = await mount(
      <>
        <DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} clock={clock} testId="d" />
        <DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} clock={clock} now={new Date("2026-10-20T00:00:00Z")} testId="e" />
        <DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} testId="f" />
      </>,
    );
    expect(byTestId(view.host, "d").textContent).toBe("数据截至 10:32");
    expect(byTestId(view.host, "e").textContent).toBe("数据截至 10月16日 10:32");
    // 不传 clock:SYSTEM_CLOCK,真实此刻已是 10-17
    expect(byTestId(view.host, "f").textContent).toBe("数据截至 10月16日 10:32");
  });

  it("DataAsOf defaults its time zone to the clock's", async () => {
    const clock = createAppClock({ timeZone: "America/New_York", now: () => new Date("2026-10-16T06:00:00Z") });
    view = await mount(
      <>
        <DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} clock={clock} testId="d" />
        <DataAsOf at="2026-10-16T02:32:05Z" labels={LABELS} clock={clock} timeZone="Asia/Shanghai" now={new Date("2026-10-16T06:00:00Z")} testId="e" />
      </>,
    );
    expect(byTestId(view.host, "d").textContent).toBe("数据截至 10月15日 22:32");
    expect(byTestId(view.host, "d").getAttribute("title")).toBe("2026-10-15 22:32:05");
    expect(byTestId(view.host, "e").textContent).toBe("数据截至 10:32");
  });

  it("RelativeTimestamp measures against the clock, with a now override", async () => {
    const clock = createAppClock({ now: () => new Date("2026-10-16T06:00:00Z") });
    view = await mount(
      <AppClockProvider clock={clock}>
        <RelativeTimestamp value="2026-10-16T05:55:00Z" locale="en" testId="a" />
        <RelativeTimestamp value="2026-10-16T05:55:00Z" locale="en" now={Date.parse("2026-10-16T06:10:00Z")} testId="b" />
      </AppClockProvider>,
    );
    expect(byTestId(view.host, "a").textContent).toBe("5 minutes ago");
    expect(byTestId(view.host, "b").textContent).toBe("15 minutes ago");
  });

  it("RelativeTimestamp reads naive strings as wall time in the clock's zone", async () => {
    const now = () => new Date("2026-10-16T06:00:00Z");
    view = await mount(
      <>
        <AppClockProvider clock={createAppClock({ now })}>
          <RelativeTimestamp value="2026-10-16 13:55:00" locale="en" testId="a" />
        </AppClockProvider>
        <AppClockProvider clock={createAppClock({ now, timeZone: "UTC" })}>
          <RelativeTimestamp value="2026-10-16T05:55:00" locale="en" testId="b" />
        </AppClockProvider>
      </>,
    );
    expect(byTestId(view.host, "a").textContent).toBe("5 minutes ago");
    expect(byTestId(view.host, "b").textContent).toBe("5 minutes ago");
  });

  it("relativeTime takes an optional time zone for naive strings", () => {
    const now = Date.parse("2026-10-16T06:00:00Z");
    expect(relativeTime("2026-10-16 13:55:00", "en", now)).toBe("5 minutes ago");
    expect(relativeTime("2026-10-16 13:55:00", "en", now, "UTC")).toBe("in 7 hours");
    expect(relativeTime("2026-10-16T13:55:00+08:00", "en", now, "UTC")).toBe("5 minutes ago");
    expect(relativeTime("2026-02-30T10:00:00Z", "en", now)).toBeNull();
  });
});

describe("useNow shared ticker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-16T17:30:00Z"));
  });

  function Cell({ interval, slot, sink }: { interval: number; slot: number; sink: Date[][] }) {
    const now = useNow(interval);
    (sink[slot] ??= []).push(now);
    return null;
  }
  function Pair({ a = 1_000, b = 1_000, sink }: { a?: number; b?: number; sink: Date[][] }) {
    return (
      <>
        <Cell interval={a} slot={0} sink={sink} />
        <Cell interval={b} slot={1} sink={sink} />
      </>
    );
  }
  const last = (list: Date[] | undefined) => list?.[list.length - 1];

  it("runs one timer per clock and interval and hands out the same Date", async () => {
    const baseline = vi.getTimerCount();
    const sink: Date[][] = [];
    view = await mount(<Pair sink={sink} />);
    expect(vi.getTimerCount()).toBe(baseline + 1);
    expect(last(sink[1])).toBe(last(sink[0]));
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(last(sink[0])?.toISOString()).toBe("2026-10-16T17:30:01.000Z");
    expect(last(sink[1])).toBe(last(sink[0]));
  });

  it("runs separate timers for different intervals and clears on the last unmount", async () => {
    const baseline = vi.getTimerCount();
    view = await mount(<Pair a={1_000} b={5_000} sink={[]} />);
    expect(vi.getTimerCount()).toBe(baseline + 2);
    await view.rerender(<Pair a={1_000} b={1_000} sink={[]} />);
    expect(vi.getTimerCount()).toBe(baseline + 1);
    await view.unmount();
    view = null;
    expect(vi.getTimerCount()).toBe(baseline);
  });

  it("useNowMs equals useNow().getTime() and updates on the same tick", async () => {
    const pairs: Array<[number, number]> = [];
    function Both() {
      const ms = useNowMs(1_000);
      pairs.push([ms, useNow(1_000).getTime()]);
      return null;
    }
    const baseline = vi.getTimerCount();
    view = await mount(<Both />);
    expect(vi.getTimerCount()).toBe(baseline + 1);
    await act(async () => vi.advanceTimersByTime(1_000));
    const [ms, time] = pairs[pairs.length - 1];
    expect(ms).toBe(time);
    expect(ms).toBe(Date.parse("2026-10-16T17:30:01Z"));
  });

  it("switches clocks through the provider without waiting for the interval", async () => {
    const first = createAppClock({ fixedDate: "2026-10-16" });
    const second = createAppClock({ fixedDate: "2026-12-31" });
    const baseline = vi.getTimerCount();
    view = await mount(
      <AppClockProvider clock={first}>
        <Ticker interval={60_000} />
      </AppClockProvider>,
    );
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-15T17:30:00.000Z");
    await view.rerender(
      <AppClockProvider clock={second}>
        <Ticker interval={60_000} />
      </AppClockProvider>,
    );
    expect(byTestId(view.host, "t").textContent).toBe("2026-12-30T17:30:00.000Z");
    expect(vi.getTimerCount()).toBe(baseline + 1);
  });

  it("advances with a fake clock on each tick", async () => {
    const clock = createFakeClock({ at: "2026-10-16T10:00:00+08:00" });
    view = await mount(
      <AppClockProvider clock={clock}>
        <Ticker interval={1_000} />
      </AppClockProvider>,
    );
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T02:00:00.000Z");
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T02:00:00.000Z");
    clock.advance(90_000);
    await act(async () => vi.advanceTimersByTime(1_000));
    expect(byTestId(view.host, "t").textContent).toBe("2026-10-16T02:01:30.000Z");
  });
});
