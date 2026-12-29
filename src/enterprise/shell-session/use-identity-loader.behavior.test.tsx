// @vitest-environment happy-dom
/**
 * 用户风险:列表页频繁切换路由时,身份复查的空闲定时器被反复取消 / 重建,白白占用主线程;
 * 没有快照时导航后仍要立即加载。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../behavior-test-utils";
import type { EnterpriseIdentityLabels } from "../identity-label";
import { useIdentityLoader, type IdentityLoaderParams } from "./use-identity-loader";
import type { EnterpriseShellSessionIdentity } from "./types";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Params = IdentityLoaderParams<EnterpriseShellSessionIdentity, unknown>;

let view: MountedView | null = null;
let requestIdle: ReturnType<typeof vi.fn>;
let cancelIdle: ReturnType<typeof vi.fn>;

function params(overrides: Partial<Params>): Params {
  return {
    locale: "zh-CN",
    pathname: "/zh-CN/app",
    fallbackName: "App",
    identityLabels: {} as EnterpriseIdentityLabels,
    refreshTick: 0,
    load: vi.fn(() => new Promise<never>(() => undefined)),
    hasSnapshot: () => true,
    applyIdentity: vi.fn(),
    onSessionSettled: vi.fn(),
    onSessionUnreachable: vi.fn(),
    onFailure: vi.fn(),
    onRefreshSettled: vi.fn(),
    recheckIntervalMs: 60_000,
    recheckOnFocus: false,
    idleTimeoutMs: 1000,
    initialValidatedAt: null,
    revalidateAfterMs: 0,
    sessionEpoch: () => 0,
    ...overrides,
  };
}

function Probe(props: Params) {
  useIdentityLoader(props);
  return null;
}

beforeEach(() => {
  requestIdle = vi.fn(() => 1);
  cancelIdle = vi.fn();
  Object.defineProperty(window, "requestIdleCallback", { configurable: true, value: requestIdle });
  Object.defineProperty(window, "cancelIdleCallback", { configurable: true, value: cancelIdle });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe("useIdentityLoader navigation", () => {
  it("does not cancel and rebuild the idle timer on every route change when a snapshot exists", async () => {
    const base = params({});
    view = await mount(<Probe {...base} />);
    for (const path of ["/zh-CN/a", "/zh-CN/b", "/zh-CN/c"]) await view.rerender(<Probe {...base} pathname={path} />);
    expect(cancelIdle).not.toHaveBeenCalled();
    expect(requestIdle.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("loads right away after navigation while there is no snapshot", async () => {
    const base = params({ hasSnapshot: () => false });
    view = await mount(<Probe {...base} />);
    expect(base.load).toHaveBeenCalledTimes(1);
    await view.rerender(<Probe {...base} pathname="/zh-CN/a" />);
    expect(base.load).toHaveBeenCalledTimes(2);
  });

  it("sends one load, not two, when a locale switch also changes the pathname without a snapshot", async () => {
    const base = params({ hasSnapshot: () => false });
    view = await mount(<Probe {...base} />);
    expect(base.load).toHaveBeenCalledTimes(1);
    await view.rerender(<Probe {...base} locale="en" pathname="/en/app" />);
    expect(base.load).toHaveBeenCalledTimes(2);
  });

  it("sends one load when an explicit refresh and a pathname change land in the same commit", async () => {
    const base = params({ hasSnapshot: () => false });
    view = await mount(<Probe {...base} />);
    await view.rerender(<Probe {...base} refreshTick={1} pathname="/zh-CN/a" />);
    expect(base.load).toHaveBeenCalledTimes(2);
  });
});
