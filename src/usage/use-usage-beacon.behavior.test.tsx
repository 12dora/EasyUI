// @vitest-environment happy-dom
/**
 * 用户风险:钩子挂在外壳上、每页都在。StrictMode 双挂载多发一条、卸载后监听还在、换页不发终值,
 * 运营数据就会重复或缺页;关掉开关后还在发,等于宿主没法停掉采集。
 */
import { act, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { cleanup, mount } from "../testing-mount";
import { useUsageBeacon, type UsageBeaconOptions } from "./use-usage-beacon";

function Probe(props: UsageBeaconOptions) {
  useUsageBeacon(props);
  return null;
}

interface FetchCall {
  url: string;
  init: RequestInit;
}

let calls: FetchCall[] = [];
let beacons: { url: string; data: Blob }[] = [];

function sentViews(): { path: string; visibleMs: number }[] {
  return calls.flatMap((call) => (JSON.parse(call.init.body as string) as { views: { path: string; visibleMs: number }[] }).views);
}

const token = () => "tok-1";

beforeEach(() => {
  calls = [];
  beacons = [];
  // 只假计时器与墙钟;单调时钟跟着假墙钟走,React 的调度不受影响
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.spyOn(performance, "now").mockImplementation(() => Date.now());
  vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(undefined);
  });
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: (url: string, data: Blob) => beacons.push({ url, data }) > 0,
  });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
});

afterEach(async () => {
  await cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "sendBeacon");
  Reflect.deleteProperty(document, "visibilityState");
});

describe("useUsageBeacon", () => {
  it("换页发出上一页终值(Bearer 头、模板路径)", async () => {
    const view = await mount(<Probe pathKey="/zh-CN/app/contracts/12" token={token} />);
    expect(calls).toHaveLength(0);
    vi.advanceTimersByTime(3_000);
    await view.rerender(<Probe pathKey="/zh-CN/app/customers" token={token} />);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/v1/usage/page-views");
    expect(calls[0]!.init.headers).toMatchObject({ Authorization: "Bearer tok-1" });
    expect(sentViews()).toEqual([expect.objectContaining({ path: "/app/contracts/[id]", visibleMs: 3_000, client: "browser" })]);
  });

  it("前台心跳重发累计值", async () => {
    await mount(<Probe pathKey="/app/a" token={token} heartbeatMs={10_000} />);
    vi.advanceTimersByTime(20_000);
    expect(sentViews().map((view) => view.visibleMs)).toEqual([10_000, 20_000]);
  });

  it("pagehide 走 sendBeacon,令牌在 body 不在 URL", async () => {
    await mount(<Probe pathKey="/app/a" token={token} />);
    vi.advanceTimersByTime(2_000);
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(calls).toHaveLength(0);
    expect(beacons).toHaveLength(1);
    expect(beacons[0]!.url).toBe("/api/v1/usage/page-views");
    expect(JSON.parse(await beacons[0]!.data.text())).toMatchObject({ accessToken: "tok-1", views: [{ path: "/app/a", visibleMs: 2_000 }] });
  });

  it("没有 sendBeacon 时 pagehide 回落 keepalive fetch(Bearer 头)", async () => {
    Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: undefined });
    await mount(<Probe pathKey="/app/a" token={token} />);
    vi.advanceTimersByTime(2_000);
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.init).toMatchObject({ keepalive: true, headers: { Authorization: "Bearer tok-1" } });
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ views: [expect.objectContaining({ path: "/app/a", visibleMs: 2_000 })] });
  });

  it("卸载发出终值并摘掉监听与心跳", async () => {
    const view = await mount(<Probe pathKey="/app/a" token={token} heartbeatMs={10_000} />);
    vi.advanceTimersByTime(5_000);
    await view.unmount();
    expect(sentViews()).toEqual([expect.objectContaining({ path: "/app/a", visibleMs: 5_000 })]);
    vi.advanceTimersByTime(60_000);
    window.dispatchEvent(new Event("pagehide"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(calls).toHaveLength(1);
    expect(beacons).toHaveLength(0);
  });

  it("StrictMode 双挂载不多发、不留第二套监听", async () => {
    const view = await mount(
      <StrictMode>
        <Probe pathKey="/app/a" token={token} heartbeatMs={10_000} />
      </StrictMode>,
    );
    expect(calls).toHaveLength(0);
    vi.advanceTimersByTime(10_000);
    expect(sentViews()).toEqual([expect.objectContaining({ path: "/app/a", visibleMs: 10_000 })]);
    await view.unmount();
    vi.advanceTimersByTime(30_000);
    expect(calls).toHaveLength(2);
  });

  it("enabled=false 或未登录时什么都不发", async () => {
    const off = await mount(<Probe pathKey="/app/a" token={token} enabled={false} heartbeatMs={1_000} />);
    const anonymous = await mount(<Probe pathKey="/app/b" token={() => null} heartbeatMs={1_000} />);
    vi.advanceTimersByTime(5_000);
    await off.unmount();
    await anonymous.unmount();
    expect(calls).toHaveLength(0);
    expect(beacons).toHaveLength(0);
  });
});
