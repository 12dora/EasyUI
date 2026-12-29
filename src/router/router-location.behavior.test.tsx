// @vitest-environment happy-dom
/**
 * User risk: 省略 history 的地址栏状态在服务端首屏按缺省值渲染(水合后跳变、表格取两次数),
 * 或宿主路由只改查询串(pushState / replaceState、宿主 Link)后筛选仍是旧值,
 * 下一次写入再把旧查询串合并回地址栏。
 */
import { act, useSyncExternalStore } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { useTableQueryWith } from "../table/use-table-query";
import { clearPendingSearch } from "../url/pending-search";
import { urlParam, type UrlStateSchema } from "../url/url-state";
import { useUrlState } from "../url/use-url-state";
import { LOCATION_EVENT, patchHistoryOnce } from "./browser-location";
import { EasyRouterProvider, type EasyRouter, type RouterLocation } from "./router";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  window.history.replaceState(null, "", "/app/orders");
  clearPendingSearch();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
});

interface View {
  tab: "info" | "log";
}
const SCHEMA: UrlStateSchema<View> = { tab: urlParam.enum(["info", "log"], "info") };
const TABLE_CONFIG = { keys: ["q"] };

function UrlHarness() {
  const [state, update] = useUrlState(SCHEMA);
  return (
    <button type="button" data-test-id="u" onClick={() => update({ tab: "log" })}>
      {state.tab}
    </button>
  );
}

function TableHarness() {
  const table = useTableQueryWith(TABLE_CONFIG);
  return <span data-test-id="t">{table.query.q}</span>;
}

/** 演示宿主路由:地址存在模块外的小 store 里,`useLocation` 按钩子规则订阅它。 */
function createHostRouter(initial: RouterLocation) {
  let location = initial;
  const listeners = new Set<() => void>();
  const subscribe = (onChange: () => void) => {
    listeners.add(onChange);
    return () => listeners.delete(onChange);
  };
  const go = (next: RouterLocation) => {
    location = next;
    listeners.forEach((listener) => listener());
  };
  const navigate = vi.fn();
  const router: EasyRouter = {
    navigate,
    useLocation: () => useSyncExternalStore(subscribe, () => location, () => location),
  };
  return { router, go, navigate };
}

function text(testId: string): string {
  return byTestId(view!.host, testId).textContent ?? "";
}

describe("宿主 useLocation", () => {
  it("地址来自宿主钩子,宿主每次跳转(只改查询串)都跟随;写入走 navigate", async () => {
    const host = createHostRouter({ pathname: "/list", search: "tab=log&q=fire" });
    view = await mount(
      <EasyRouterProvider router={host.router}>
        <UrlHarness />
        <TableHarness />
      </EasyRouterProvider>,
    );
    expect(text("u")).toBe("log");
    expect(text("t")).toBe("fire");

    await act(async () => host.go({ pathname: "/list", search: "?q=water" }));
    expect(text("u")).toBe("info");
    expect(text("t")).toBe("water");

    act(() => {
      byTestId(view!.host, "u").click();
    });
    // 合并的是宿主最新的查询串,不是挂载时的旧值。
    expect(host.navigate).toHaveBeenCalledWith("/list?q=water&tab=log", { replace: true, scroll: false });
  });

  it("服务端首屏就按宿主地址渲染", () => {
    const host = createHostRouter({ pathname: "/list", search: "tab=log&q=fire" });
    const html = renderToString(
      <EasyRouterProvider router={host.router}>
        <UrlHarness />
        <TableHarness />
      </EasyRouterProvider>,
    );
    expect(html).toContain(">log<");
    expect(html).toContain(">fire<");
  });

  it("没有 useLocation 的服务端首屏按缺省值(文档约定:要服务端正确就给 useLocation 或显式 adapter)", () => {
    expect(renderToString(<UrlHarness />)).toContain(">info<");
  });
});

describe("没挂 Provider:pushState / replaceState 也会重读", () => {
  it("宿主路由直接改 history(不触发 popstate)后状态跟随", async () => {
    view = await mount(
      <>
        <UrlHarness />
        <TableHarness />
      </>,
    );
    expect(text("u")).toBe("info");
    await act(async () => {
      window.history.pushState(null, "", "/app/orders?tab=log&q=fire");
    });
    expect(text("u")).toBe("log");
    expect(text("t")).toBe("fire");
    await act(async () => {
      window.history.replaceState(null, "", "/app/orders?q=ice");
    });
    expect(text("u")).toBe("info");
    expect(text("t")).toBe("ice");
  });

  it("包装只做一次:重复 patch 后每次写入只通知一次", async () => {
    patchHistoryOnce();
    patchHistoryOnce();
    const onChange = vi.fn();
    window.addEventListener(LOCATION_EVENT, onChange);
    await act(async () => {
      window.history.pushState(null, "", "/app/orders?x=1");
    });
    window.removeEventListener(LOCATION_EVENT, onChange);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(window.location.search).toBe("?x=1");
  });
});
