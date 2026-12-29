// @vitest-environment happy-dom
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

// 测试专用:复用 enterprise 层的挂载工具(仅测试期依赖)。
import { mount, type MountedView } from "../enterprise/behavior-test-utils";

import { geolocationFailureOf, useGeolocation, type GeolocationModel, type UseGeolocationOptions } from "./use-geolocation";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface PendingCall {
  ok: (position: GeolocationPosition) => void;
  fail: (error: GeolocationPositionError) => void;
  options: PositionOptions | undefined;
}

let view: MountedView | null = null;
let calls: PendingCall[] = [];
let model: GeolocationModel;

function stubGeolocation() {
  calls = [];
  const getCurrentPosition = vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null, options?: PositionOptions) => {
    calls.push({ ok, fail: fail ?? (() => undefined), options });
  });
  Object.defineProperty(navigator, "geolocation", { value: { getCurrentPosition }, configurable: true });
  return getCurrentPosition;
}

function position(accuracy: number, timestamp = 1_700_000_000_000): GeolocationPosition {
  return { coords: { latitude: 31.23, longitude: 121.47, accuracy }, timestamp } as unknown as GeolocationPosition;
}

function error(code: number): GeolocationPositionError {
  return { code, message: "" } as GeolocationPositionError;
}

function Probe({ options }: { options?: UseGeolocationOptions }) {
  model = useGeolocation(options);
  return null;
}

async function start(options?: UseGeolocationOptions) {
  view = await mount(<Probe options={options} />);
}

async function run(fn: () => void) {
  await act(async () => {
    fn();
  });
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  Reflect.deleteProperty(navigator, "geolocation");
  vi.restoreAllMocks();
});

describe("geolocationFailureOf", () => {
  it("maps W3C codes", () => {
    expect(geolocationFailureOf(1)).toBe("denied");
    expect(geolocationFailureOf(3)).toBe("timeout");
    expect(geolocationFailureOf(2)).toBe("unavailable");
    expect(geolocationFailureOf(0)).toBe("unavailable");
  });
});

describe("useGeolocation", () => {
  it("uses coarse then replaces with a more accurate precise fix", async () => {
    stubGeolocation();
    await start();
    expect(model.phase).toBe("idle");
    await run(() => model.locate());
    expect(model.phase).toBe("locating");
    expect(calls[0]?.options).toEqual({ enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 });
    await run(() => calls[0]?.ok(position(180.4)));
    expect(model.phase).toBe("refining");
    expect(model.location?.accuracyM).toBe(180);
    expect(calls[1]?.options).toEqual({ enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    await run(() => calls[1]?.ok(position(12.6)));
    expect(model.phase).toBe("done");
    expect(model.location).toMatchObject({ latitude: 31.23, longitude: 121.47, accuracyM: 13 });
    expect(model.location?.capturedAt).toBe(new Date(1_700_000_000_000).toISOString());
  });

  it("keeps the coarse fix when precise is worse or fails", async () => {
    stubGeolocation();
    await start();
    await run(() => model.locate());
    await run(() => calls[0]?.ok(position(50)));
    await run(() => calls[1]?.ok(position(300)));
    expect(model.phase).toBe("done");
    expect(model.location?.accuracyM).toBe(50);

    await run(() => model.locate());
    await run(() => calls[2]?.ok(position(50)));
    await run(() => calls[3]?.fail(error(3)));
    expect(model.phase).toBe("done");
    expect(model.location?.accuracyM).toBe(50);
    expect(model.failure).toBeNull();
  });

  it("falls back to precise on coarse timeout and that result is terminal", async () => {
    stubGeolocation();
    await start();
    await run(() => model.locate());
    await run(() => calls[0]?.fail(error(3)));
    expect(model.phase).toBe("locating");
    expect(calls[1]?.options?.enableHighAccuracy).toBe(true);
    await run(() => calls[1]?.ok(position(25)));
    expect(model.phase).toBe("done");
    expect(model.location?.accuracyM).toBe(25);
    expect(calls).toHaveLength(2);

    await run(() => model.locate());
    await run(() => calls[2]?.fail(error(3)));
    await run(() => calls[3]?.fail(error(3)));
    expect(model.phase).toBe("failed");
    expect(model.failure).toBe("timeout");
    expect(model.location).toBeNull();
  });

  it("stops on denied or unavailable without a precise attempt", async () => {
    stubGeolocation();
    await start();
    await run(() => model.locate());
    await run(() => calls[0]?.fail(error(1)));
    expect(model.phase).toBe("failed");
    expect(model.failure).toBe("denied");
    expect(calls).toHaveLength(1);

    await run(() => model.locate());
    await run(() => calls[1]?.fail(error(2)));
    expect(model.failure).toBe("unavailable");
    expect(calls).toHaveLength(2);
  });

  it("fails as unavailable when the API is missing", async () => {
    Reflect.deleteProperty(navigator, "geolocation");
    await start();
    await run(() => model.locate());
    expect(model.phase).toBe("failed");
    expect(model.failure).toBe("unavailable");
  });

  it("skips the precise pass when refine is false and honours custom options", async () => {
    stubGeolocation();
    const coarse = { timeout: 1234 };
    await start({ refine: false, coarse });
    await run(() => model.locate());
    expect(calls[0]?.options).toEqual(coarse);
    await run(() => calls[0]?.ok(position(80)));
    expect(model.phase).toBe("done");
    expect(calls).toHaveLength(1);

    await run(() => model.locate());
    await run(() => calls[1]?.fail(error(3)));
    expect(model.failure).toBe("timeout");
    expect(calls).toHaveLength(2);
  });

  it("falls back to Date.now() when the timestamp is invalid", async () => {
    stubGeolocation();
    vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
    await start({ refine: false });
    await run(() => model.locate());
    await run(() => calls[0]?.ok(position(10, 0)));
    expect(model.location?.capturedAt).toBe(new Date(1_800_000_000_000).toISOString());
  });

  it("discards stale callbacks after reset, re-locate and unmount", async () => {
    stubGeolocation();
    await start();
    await run(() => model.locate());
    await run(() => model.reset());
    expect(model.phase).toBe("idle");
    await run(() => calls[0]?.ok(position(10)));
    expect(model.phase).toBe("idle");
    expect(model.location).toBeNull();
    expect(calls).toHaveLength(1);

    await run(() => model.locate());
    await run(() => model.locate());
    await run(() => calls[1]?.ok(position(10)));
    expect(model.phase).toBe("locating");
    await run(() => calls[2]?.ok(position(70)));
    expect(model.location?.accuracyM).toBe(70);

    await view?.unmount();
    view = null;
    await act(async () => {
      calls[3]?.ok(position(5));
    });
    expect(calls).toHaveLength(4);
  });
});

describe("useGeolocation overall budget", () => {
  it("shows failed after the overall budget but still accepts a late Allow", async () => {
    stubGeolocation();
    vi.useFakeTimers();
    try {
      await start();
      await run(() => model.locate());
      await run(() => vi.advanceTimersByTime(16_999));
      expect(model.phase).toBe("locating");
      await run(() => vi.advanceTimersByTime(2));
      expect(model.phase).toBe("failed");
      expect(model.failure).toBe("timeout");
      // 用户事后才点「允许」:迟到的结果仍然落地。
      await run(() => calls[0]?.ok(position(10)));
      expect(model.phase).toBe("refining");
      await run(() => calls[1]?.ok(position(4)));
      expect(model.phase).toBe("done");
      expect(model.location?.accuracyM).toBe(4);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the coarse fix when only the precise pass hangs; a normal finish is not overridden", async () => {
    stubGeolocation();
    vi.useFakeTimers();
    try {
      await start();
      await run(() => model.locate());
      await run(() => calls[0]?.ok(position(60)));
      expect(model.phase).toBe("refining");
      await run(() => vi.advanceTimersByTime(17_001));
      expect(model.phase).toBe("done");
      expect(model.location?.accuracyM).toBe(60);
      // 迟到的更准结果仍会替换。
      await run(() => calls[1]?.ok(position(5)));
      expect(model.location?.accuracyM).toBe(5);

      await run(() => model.locate());
      await run(() => calls[2]?.ok(position(60)));
      await run(() => calls[3]?.ok(position(5)));
      await run(() => vi.advanceTimersByTime(60_000));
      expect(model.phase).toBe("done");
      expect(model.location?.accuracyM).toBe(5);
    } finally {
      vi.useRealTimers();
    }
  });
});
