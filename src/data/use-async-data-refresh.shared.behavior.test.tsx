// @vitest-environment happy-dom
/**
 * 用户风险:一个页面上多个自动刷新的数据源各挂一对 document / window 监听,
 * 回到前台时重复订阅被漏摘,或某个数据源卸载后别的数据源跟着失效。
 */
import { act, useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { resolveRefreshPolicy, useRefreshTriggers, type RefreshOptions } from "./use-async-data-refresh";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

function Source({ options, onRefresh }: { options: RefreshOptions; onRefresh: () => void }) {
  const refresh = useRef<(() => void) | null>(onRefresh);
  const fetchedAt = useRef(0);
  useRefreshTriggers(true, resolveRefreshPolicy(options), refresh, fetchedAt);
  return null;
}

const calls = (spy: { mock: { calls: unknown[][] } }, type: string) => spy.mock.calls.filter(([name]) => name === type).length;

describe("useRefreshTriggers 共享订阅", () => {
  it("N 个数据源只挂一个 visibilitychange 与一个 focus 监听", async () => {
    const addDoc = vi.spyOn(document, "addEventListener");
    const addWin = vi.spyOn(window, "addEventListener");
    const hits = [vi.fn(), vi.fn(), vi.fn()];
    view = await mount(
      <>
        {hits.map((hit, index) => (
          <Source key={index} options={{ refetchOnFocus: true, staleAfterMs: 0 }} onRefresh={hit} />
        ))}
      </>,
    );
    expect(calls(addDoc, "visibilitychange")).toBe(1);
    expect(calls(addWin, "focus")).toBe(1);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    for (const hit of hits) expect(hit).toHaveBeenCalledTimes(1);
  });

  it("没有数据源要求聚焦重取时不挂 focus;最后一个离开后摘掉监听", async () => {
    const addWin = vi.spyOn(window, "addEventListener");
    const removeDoc = vi.spyOn(document, "removeEventListener");
    view = await mount(<Source options={{ pollMs: 1000 }} onRefresh={() => undefined} />);
    expect(calls(addWin, "focus")).toBe(0);
    await view.unmount();
    view = null;
    expect(calls(removeDoc, "visibilitychange")).toBe(1);
  });

  it("一个数据源卸载,其余的仍收到页面事件", async () => {
    const stay = vi.fn();
    const leave = vi.fn();
    view = await mount(
      <>
        <Source key="a" options={{ refetchOnFocus: true, staleAfterMs: 0 }} onRefresh={stay} />
        <Source key="b" options={{ refetchOnFocus: true, staleAfterMs: 0 }} onRefresh={leave} />
      </>,
    );
    await view.rerender(<Source key="a" options={{ refetchOnFocus: true, staleAfterMs: 0 }} onRefresh={stay} />);
    await act(async () => {
      window.dispatchEvent(new Event("focus"));
    });
    expect(stay).toHaveBeenCalledTimes(1);
    expect(leave).not.toHaveBeenCalled();
  });
});
