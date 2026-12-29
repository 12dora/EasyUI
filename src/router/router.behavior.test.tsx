// @vitest-environment happy-dom
/**
 * User risk: 宿主挂了路由 Provider,库内链接仍整页刷新(丢状态、慢);或 Provider 抢走了宿主
 * 显式传入的 renderLink / history / navigate;或省略 history 的地址栏状态不写地址栏、
 * 前进后退不还原;Ctrl/⌘ 点击被拦截,用户没法在新标签页打开。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { createDemoIdentity } from "../demo/identity";
import { DemoRoleSwitch } from "../demo/demo-role-switch";
import { GuardedLink } from "../permission/guarded-link";
import { useTableQueryWith } from "../table/use-table-query";
import { clearPendingSearch } from "../url/pending-search";
import { urlParam, type HistoryAdapter, type UrlStateSchema } from "../url/url-state";
import { useUrlState } from "../url/use-url-state";
import { EasyRouterProvider, RouterLink, useEasyRouter, useRouterHistory, type EasyRouter, type RouterLinkProps } from "./router";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => {
  window.history.replaceState(null, "", "/app/orders");
  clearPendingSearch();
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.localStorage.clear();
});

async function render(node: ReactNode) {
  view = await mount(node);
  return view.host;
}

function clickEvent(init: MouseEventInit = {}): MouseEvent {
  return new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
}

function dispatch(element: Element, event: Event) {
  act(() => {
    element.dispatchEvent(event);
  });
  return event;
}

/** 点击并返回「库是否 preventDefault」;随后在 document 上兜底阻止,happy-dom 不真跳转。 */
function clickPrevented(element: Element, init: MouseEventInit = {}): boolean {
  let prevented = false;
  document.addEventListener(
    "click",
    (event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true },
  );
  dispatch(element, clickEvent(init));
  return prevented;
}

const hostLinkProps: RouterLinkProps[] = [];
function HostLink(props: RouterLinkProps) {
  hostLinkProps.push(props);
  return (
    <a href={props.href} data-test-id={props.testId} data-host-link="true" className={props.className}>
      {props.children}
    </a>
  );
}

describe("RouterLink", () => {
  it("没挂 Provider:原生 <a>,属性与 data-test-id 齐全,普通点击不拦截", async () => {
    const host = await render(
      <RouterLink href="/app/x" testId="l" className="c" title="t" target="_self" rel="noopener" role="menuitem" aria-label="前往">
        前往
      </RouterLink>,
    );
    const el = byTestId(host, "l");
    expect(el.tagName).toBe("A");
    expect(el.getAttribute("href")).toBe("/app/x");
    expect(el.className).toBe("c");
    expect(el.getAttribute("title")).toBe("t");
    expect(el.getAttribute("rel")).toBe("noopener");
    expect(el.getAttribute("role")).toBe("menuitem");
    expect(el.getAttribute("aria-label")).toBe("前往");
    expect(clickPrevented(el)).toBe(false);
  });

  it("Provider 给了 Link:渲染宿主 Link,全部属性原样转交", async () => {
    hostLinkProps.length = 0;
    const host = await render(
      <EasyRouterProvider router={{ Link: HostLink }}>
        <RouterLink href="/app/y" testId="l" replace scroll={false} prefetch target="_blank" aria-label="详情">
          详情
        </RouterLink>
      </EasyRouterProvider>,
    );
    expect(byTestId(host, "l").dataset.hostLink).toBe("true");
    expect(hostLinkProps.at(-1)).toMatchObject({
      href: "/app/y",
      testId: "l",
      replace: true,
      scroll: false,
      prefetch: true,
      target: "_blank",
      "aria-label": "详情",
    });
  });

  it("只给 navigate:普通点击走宿主跳转;Ctrl 点击、新窗口打开时不接管", async () => {
    const navigate = vi.fn();
    const onClick = vi.fn();
    const host = await render(
      <EasyRouterProvider router={{ navigate }}>
        <RouterLink href="/app/z" testId="l" replace onClick={onClick}>
          z
        </RouterLink>
        <RouterLink href="/app/blank" testId="blank" target="_blank">
          blank
        </RouterLink>
      </EasyRouterProvider>,
    );
    const link = byTestId(host, "l");
    expect(clickPrevented(link)).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/app/z", { replace: true, scroll: undefined });

    navigate.mockClear();
    expect(clickPrevented(link, { ctrlKey: true })).toBe(false);
    expect(clickPrevented(byTestId(host, "blank"))).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("嵌套 Provider 按字段覆盖:内层只给 Link 时仍用外层 navigate", async () => {
    const navigate = vi.fn();
    let seen: Required<EasyRouter> | null = null;
    function Probe() {
      seen = useEasyRouter();
      return null;
    }
    await render(
      <EasyRouterProvider router={{ navigate }}>
        <EasyRouterProvider router={{ Link: HostLink }}>
          <Probe />
        </EasyRouterProvider>
      </EasyRouterProvider>,
    );
    expect(seen!.Link).toBe(HostLink);
    seen!.navigate("/a", { replace: true });
    expect(navigate).toHaveBeenCalledWith("/a", { replace: true });
  });

  it("useEasyRouter 没挂 Provider 时 Link / navigate 也有值", async () => {
    let seen: Required<EasyRouter> | null = null;
    function Probe() {
      seen = useEasyRouter();
      return null;
    }
    await render(<Probe />);
    expect(seen!.Link).toBe(RouterLink);
    expect(typeof seen!.navigate).toBe("function");
  });
});

describe("useRouterHistory", () => {
  function HistoryProbe() {
    const history = useRouterHistory();
    return (
      <button type="button" data-test-id="h" onClick={() => history.replace("/app/orders?tab=log")}>
        {`${history.pathname}${history.search}`}
      </button>
    );
  }

  it("没挂 Provider:replaceState 写地址栏(不整页加载)并重读;popstate 也重读", async () => {
    const host = await render(<HistoryProbe />);
    const button = byTestId(host, "h");
    expect(button.textContent).toBe("/app/orders");
    dispatch(button, clickEvent());
    expect(window.location.search).toBe("?tab=log");
    expect(button.textContent).toBe("/app/orders?tab=log");

    window.history.replaceState(null, "", "/app/orders?tab=info");
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(button.textContent).toBe("/app/orders?tab=info");
  });

  it("挂了 Provider:写入走 navigate(replace、不滚动)", async () => {
    const navigate = vi.fn();
    const host = await render(
      <EasyRouterProvider router={{ navigate }}>
        <HistoryProbe />
      </EasyRouterProvider>,
    );
    dispatch(byTestId(host, "h"), clickEvent());
    expect(navigate).toHaveBeenCalledWith("/app/orders?tab=log", { replace: true, scroll: false });
  });
});

interface View {
  tab: "info" | "log";
}
const SCHEMA: UrlStateSchema<View> = { tab: urlParam.enum(["info", "log"], "info") };

function UrlHarness({ history }: { history?: HistoryAdapter | null }) {
  const [state, update] = useUrlState(SCHEMA, history);
  return (
    <button type="button" data-test-id="u" onClick={() => update({ tab: "log" })}>
      {state.tab}
    </button>
  );
}

describe("useUrlState / useTableQueryWith 省略 history", () => {
  it("useUrlState 省略 history → Provider navigate;显式 adapter 优先;null 不写地址栏", async () => {
    const navigate = vi.fn();
    const replaced: string[] = [];
    const adapter: HistoryAdapter = { pathname: "/p", search: "", replace: (href) => replaced.push(href) };
    const host = await render(
      <EasyRouterProvider router={{ navigate }}>
        <div data-test-id="router">
          <UrlHarness />
        </div>
        <div data-test-id="explicit">
          <UrlHarness history={adapter} />
        </div>
        <div data-test-id="local">
          <UrlHarness history={null} />
        </div>
      </EasyRouterProvider>,
    );
    const button = (scope: string) => byTestId(byTestId(host, scope), "u");
    dispatch(button("router"), clickEvent());
    expect(navigate).toHaveBeenCalledWith("/app/orders?tab=log", { replace: true, scroll: false });
    expect(button("router").textContent).toBe("log");

    navigate.mockClear();
    dispatch(button("explicit"), clickEvent());
    expect(replaced).toEqual(["/p?tab=log"]);
    dispatch(button("local"), clickEvent());
    expect(button("local").textContent).toBe("log");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("useUrlState 没挂 Provider:直接写地址栏", async () => {
    const host = await render(<UrlHarness />);
    dispatch(byTestId(host, "u"), clickEvent());
    expect(window.location.search).toBe("?tab=log");
    expect(byTestId(host, "u").textContent).toBe("log");
  });

  it("useTableQueryWith 省略 history → Provider navigate", async () => {
    const navigate = vi.fn();
    const config = { keys: ["q"] };
    function TableHarness() {
      const table = useTableQueryWith(config);
      return <button type="button" data-test-id="t" onClick={() => table.setSearch("q", "fire")} />;
    }
    const host = await render(
      <EasyRouterProvider router={{ navigate }}>
        <TableHarness />
      </EasyRouterProvider>,
    );
    dispatch(byTestId(host, "t"), clickEvent());
    expect(navigate).toHaveBeenCalledWith("/app/orders?q=fire", { replace: true, scroll: false });
  });
});

describe("组件接线", () => {
  it("GuardedLink 没给 renderLink 时用 Provider 的 Link;renderLink 优先", async () => {
    const host = await render(
      <EasyRouterProvider router={{ Link: HostLink }}>
        <GuardedLink href="/app/a" testId="a">
          a
        </GuardedLink>
        <GuardedLink href="/app/b" testId="b" renderLink={(args) => <a href={args.href} data-test-id={args.testId} data-custom="true" />}>
          b
        </GuardedLink>
      </EasyRouterProvider>,
    );
    expect(byTestId(host, "a").dataset.hostLink).toBe("true");
    expect(byTestId(host, "b").dataset.custom).toBe("true");
  });

  it("DemoRoleSwitch 默认跳转走 Provider navigate;显式 navigate 优先", async () => {
    const roles = [
      { key: "sales", label: "业务员" },
      { key: "finance", label: "财务" },
    ] as const;
    const identity = createDemoIdentity({ storageKey: "test.router.demo", roles, defaultRole: "sales" });
    const routerNavigate = vi.fn();
    const host = await render(
      <EasyRouterProvider router={{ navigate: routerNavigate }}>
        <DemoRoleSwitch identity={identity} homeHref="/app" />
      </EasyRouterProvider>,
    );
    const select = byTestId(host, "demo-role-switch-select") as HTMLSelectElement;
    select.value = "finance";
    await change(select);
    expect(routerNavigate).toHaveBeenCalledWith("/app");
  });
});
