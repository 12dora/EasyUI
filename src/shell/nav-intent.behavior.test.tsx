// @vitest-environment happy-dom
/**
 * 用户风险:远端访问时点侧栏要等 300~1500ms 路由提交,标记才动 —— 侧栏"跟不着手指"。
 * useNavIntent 让标记先走一步,但它必须在导航落地 / 中止后老实让位给真实路由,
 * 否则用户会看到一个永远选中的错误条目。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { NAV_INTENT_TIMEOUT_MS, useNavIntent, type NavIntent, type NavIntentOptions } from "./nav-intent";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let latest: NavIntent | null = null;

function Probe({ pathname, options }: { pathname: string; options?: NavIntentOptions }) {
  latest = useNavIntent(pathname, options);
  return <div data-test-id="nav" data-path={latest.path} data-pending={String(latest.pending)} />;
}

function snapshot(): { path: string; pending: boolean } {
  if (latest === null) throw new Error("Probe not mounted");
  return { path: latest.path, pending: latest.pending };
}

async function intent(href: string): Promise<void> {
  await act(async () => latest?.onIntent(href));
}

let view: MountedView | null = null;

/** 设置 happy-dom 当前地址(兜底会拿它判断是否已在目标页)。 */
function setLocation(url: string): void {
  (window as unknown as { happyDOM: { setURL(url: string): void } }).happyDOM.setURL(url);
}

afterEach(async () => {
  await view?.unmount();
  view = null;
  latest = null;
  setLocation("http://localhost/");
  vi.useRealTimers();
});

describe("useNavIntent", () => {
  it("没有意图时就是真实 pathname", async () => {
    view = await mount(<Probe pathname="/orders" />);
    expect(snapshot()).toEqual({ path: "/orders", pending: false });
  });

  it("点当前页是空操作:不产生 pending", async () => {
    view = await mount(<Probe pathname="/orders" />);
    await intent("/orders");
    expect(snapshot()).toEqual({ path: "/orders", pending: false });
  });

  it("点当前页时连 query/hash 也算同一页", async () => {
    view = await mount(<Probe pathname="/orders" />);
    await intent("/orders?status=open");
    expect(snapshot()).toEqual({ path: "/orders", pending: false });
  });

  it("意图立即生效,pathname 一变(哪怕落在重定向目标上)就让位", async () => {
    view = await mount(<Probe pathname="/orders" />);
    await intent("/settings/profile?tab=basic#top");
    expect(snapshot()).toEqual({ path: "/settings/profile", pending: true });

    await view.rerender(<Probe pathname="/settings/security" />);
    expect(snapshot()).toEqual({ path: "/settings/security", pending: false });
  });

  it("pending 期间再点一次就换目标", async () => {
    view = await mount(<Probe pathname="/orders" />);
    await intent("/library");
    await intent("/settings");
    expect(snapshot()).toEqual({ path: "/settings", pending: true });

    await view.rerender(<Probe pathname="/settings" />);
    expect(snapshot()).toEqual({ path: "/settings", pending: false });
  });

  it("pending 期间点当前页:撤销旧意图,以最后一次点击为准", async () => {
    view = await mount(<Probe pathname="/orders" />);
    await intent("/library");
    expect(snapshot()).toEqual({ path: "/library", pending: true });

    await intent("/orders");
    expect(snapshot()).toEqual({ path: "/orders", pending: false });
  });

  it("导航落地后再后退回原页,陈旧的意图不会复活", async () => {
    view = await mount(<Probe pathname="/orders" />);
    await intent("/library");
    await view.rerender(<Probe pathname="/library" />);
    await view.rerender(<Probe pathname="/orders" />);
    expect(snapshot()).toEqual({ path: "/orders", pending: false });
  });
});

describe("useNavIntent 卡住兜底", () => {
  it("stuckFallback=clear:超时弹回真实路由,不整页跳转", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    const options: NavIntentOptions = { stuckFallback: "clear", assign };
    view = await mount(<Probe pathname="/orders" options={options} />);
    await intent("/library");

    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS - 1));
    expect(snapshot()).toEqual({ path: "/library", pending: true });

    await act(async () => vi.advanceTimersByTime(1));
    expect(snapshot()).toEqual({ path: "/orders", pending: false });
    expect(assign).not.toHaveBeenCalled();
  });

  it("缺省:超时仍未落地就整页跳转到带 query/hash 的原 href,整页加载期间保持 pending", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign }} />);
    await intent("/library?tab=all#top");

    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS - 1));
    expect(assign).not.toHaveBeenCalled();
    expect(snapshot()).toEqual({ path: "/library", pending: true });

    await act(async () => vi.advanceTimersByTime(1));
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith("/library?tab=all#top");
    // 整页加载期间保持 pending:标记与进度条不回退。
    expect(snapshot()).toEqual({ path: "/library", pending: true });
  });

  it("timeoutMs 可配:按自定义时长兜底", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign, timeoutMs: 2000 }} />);
    await intent("/library");
    await act(async () => vi.advanceTimersByTime(1999));
    expect(assign).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(assign).toHaveBeenCalledWith("/library");
  });

  it("timeoutMs <= 0 关闭定时器:既不跳转也不自动清除", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign, timeoutMs: 0 }} />);
    await intent("/library");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS * 10));
    expect(assign).not.toHaveBeenCalled();
    expect(snapshot()).toEqual({ path: "/library", pending: true });
  });

  it("超时前路由落地:不整页跳转", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign }} />);
    await intent("/library");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS - 1000));
    await view.rerender(<Probe pathname="/library" options={{ assign }} />);
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS * 2));
    expect(assign).not.toHaveBeenCalled();
    expect(snapshot()).toEqual({ path: "/library", pending: false });
  });

  it("超时前点当前页撤销意图:不整页跳转", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign }} />);
    await intent("/library");
    await intent("/orders");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS * 2));
    expect(assign).not.toHaveBeenCalled();
  });

  it("宿主每次渲染传新的 assign 不会重置计时,到点调用的是最新的 assign", async () => {
    vi.useFakeTimers();
    const first = vi.fn();
    const second = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign: first }} />);
    await intent("/library");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS - 1000));
    await view.rerender(<Probe pathname="/orders" options={{ assign: second }} />);
    await act(async () => vi.advanceTimersByTime(1000));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith("/library");
  });

  it("第二次意图重置超时定时器,兜底跳转到最后一次的目标", async () => {
    vi.useFakeTimers();
    const assign = vi.fn();
    view = await mount(<Probe pathname="/orders" options={{ assign }} />);
    await intent("/library");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS - 1000));
    await intent("/settings");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS - 1000));
    expect(snapshot()).toEqual({ path: "/settings", pending: true });
    expect(assign).not.toHaveBeenCalled();

    await act(async () => vi.advanceTimersByTime(1000));
    expect(assign).toHaveBeenCalledTimes(1);
    expect(assign).toHaveBeenCalledWith("/settings");
    expect(snapshot()).toEqual({ path: "/settings", pending: true });
  });
});

describe("useNavIntent 卡住兜底:已在目标地址", () => {
  it("已经在目标地址(末尾斜杠 / 编码差异 / 重定向回起点):不重载,只清意图", async () => {
    vi.useFakeTimers();
    setLocation("http://localhost/%E5%AE%A2%E6%88%B7?status=open");
    const assign = vi.fn();
    view = await mount(<Probe pathname="/客户" options={{ assign }} />);
    await intent("/客户/?status=open#top");
    expect(snapshot().pending).toBe(true);
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS));
    expect(assign).not.toHaveBeenCalled();
    expect(snapshot()).toEqual({ path: "/客户", pending: false });
  });

  it("query 不同仍算不同地址:照常整页跳转", async () => {
    vi.useFakeTimers();
    setLocation("http://localhost/orders?status=open");
    const assign = vi.fn();
    view = await mount(<Probe pathname="/library" options={{ assign }} />);
    await intent("/orders?status=closed");
    await act(async () => vi.advanceTimersByTime(NAV_INTENT_TIMEOUT_MS));
    expect(assign).toHaveBeenCalledWith("/orders?status=closed");
  });
});
