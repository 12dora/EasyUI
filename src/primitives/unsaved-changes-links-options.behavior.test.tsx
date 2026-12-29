// @vitest-environment happy-dom
/**
 * User risk: 列表行 / 页签链接是 `replace` / `scroll={false}`,有草稿时被守卫拦下、确认离开后却变成 push:
 * 历史里多一条(返回键要多按一次)、页面滚回顶部。这里断言标记从被点的 `<a>` 读回、原样交给 `navigate`,
 * 库内链接、宿主 Link、组件 `renderLink` 展开属性都带得上。
 */
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";

import { byTestId, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { EasyRouterProvider, RouterLink, type NavigateOptions, type RouterLinkProps } from "../router/router";
import { BottomTabBar } from "../compact/bottom-tab-bar";
import type { LinkRenderArgs } from "../router/router";
import { ListRow } from "./list-row";
import { UnsavedChangesProvider, useUnsavedChanges, type UnsavedChangesProviderProps } from "./unsaved-changes";
import type { LeaveTask } from "./unsaved-changes-dialog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
let navigate: Mock<(href: string, options?: NavigateOptions) => void>;

/** 冒泡到 window 末尾时拦下,happy-dom 不真的跳页。 */
function stopNavigation(event: MouseEvent): void {
  event.preventDefault();
}

beforeEach(() => {
  installReducedMotion(true);
  window.history.replaceState(null, "", "/app/orders/7/edit");
  navigate = vi.fn();
  window.addEventListener("click", stopNavigation);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  window.removeEventListener("click", stopNavigation);
  vi.restoreAllMocks();
});

/** 编辑页:登记脏来源(可带自己的保存),页内一个不带标记的返回链接。 */
function EditorPage({ save }: { save?: LeaveTask }) {
  useUnsavedChanges(true, { save });
  return (
    <a href="/app/orders" data-test-id="back">
      返回列表
    </a>
  );
}

function tree(page: ReactNode, props: Partial<UnsavedChangesProviderProps> = {}): ReactNode {
  return (
    <UnsavedChangesProvider locale="zh-CN" historyGuard={false} navigate={navigate} testId="guard" {...props}>
      {page}
    </UnsavedChangesProvider>
  );
}

/** 守卫交给 `navigate` 的是被点链接解析后的绝对地址(浏览器本会打开的那个)。 */
const abs = (path: string) => new URL(path, window.location.href).href;

async function press(testId: string): Promise<void> {
  await act(async () => {
    byTestId(document.body, testId).dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  });
}

describe("站内链接:链接的 replace / scroll 带到确认后的跳转", () => {
  function FlagLinks() {
    return (
      <>
        <a href="/app/orders" data-nav-replace="" data-test-id="replace">
          替换
        </a>
        <a href="/app/orders" data-nav-scroll="false" data-test-id="no-scroll">
          不滚动
        </a>
        <a href="/app/orders" data-nav-replace="" data-nav-scroll="false" data-test-id="both">
          两者
        </a>
      </>
    );
  }

  const cases: Array<[string, NavigateOptions]> = [
    ["replace", { replace: true }],
    ["no-scroll", { scroll: false }],
    ["both", { replace: true, scroll: false }],
  ];

  for (const [testId, expected] of cases) {
    it(`data-nav-* → navigate(href, ${JSON.stringify(expected)})`, async () => {
      view = await mount(tree(<><EditorPage /><FlagLinks /></>));
      await press(testId);
      await press("guard-leave");
      expect(navigate).toHaveBeenCalledWith(abs("/app/orders"), expected);
    });
  }

  it("没有标记:options 为 undefined(宿主路由按缺省 push、滚动)", async () => {
    view = await mount(tree(<EditorPage />));
    await press("back");
    await press("guard-leave");
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0][0]).toBe(abs("/app/orders"));
    expect(navigate.mock.calls[0][1]).toBeUndefined();
  });

  it("保存并离开同样带上标记", async () => {
    view = await mount(tree(<><EditorPage save={() => true} /><FlagLinks /></>));
    await press("both");
    await press("guard-save");
    await act(async () => undefined);
    expect(navigate).toHaveBeenCalledWith(abs("/app/orders"), { replace: true, scroll: false });
  });

  it("库内原生链接(RouterLink replace scroll={false}):有宿主 navigate 时也写标记,确认后照样 replace、不滚动", async () => {
    const routerNavigate = vi.fn();
    view = await mount(
      <EasyRouterProvider router={{ navigate: routerNavigate }}>
        {tree(
          <>
            <EditorPage />
            <RouterLink href="/app/orders?view=list" replace scroll={false} testId="router-link">
              列表
            </RouterLink>
          </>,
          { navigate: undefined },
        )}
      </EasyRouterProvider>,
    );
    const anchor = byTestId(view.host, "router-link");
    expect(anchor.getAttribute("data-nav-replace")).toBe("");
    expect(anchor.getAttribute("data-nav-scroll")).toBe("false");
    await press("router-link");
    // 被拦下的点击链接自己不跳;确认后由守卫跳一次。
    expect(routerNavigate).not.toHaveBeenCalled();
    await press("guard-leave");
    expect(routerNavigate.mock.calls).toEqual([[abs("/app/orders?view=list"), { replace: true, scroll: false }]]);
  });
});

describe("宿主自己的 Link / renderLink:展开属性即带上标记", () => {
  /** 宿主路由 Link:只去掉库的行为字段,其余属性展开到 <a>(典型的 next/link 包装)。 */
  function HostLink({ testId, replace: _replace, scroll: _scroll, prefetch: _prefetch, ...anchor }: RouterLinkProps) {
    return <a {...anchor} data-test-id={testId} />;
  }

  it("EasyRouterProvider 的 Link:RouterLink replace scroll={false} 确认后照样带上", async () => {
    view = await mount(
      <EasyRouterProvider router={{ Link: HostLink }}>
        {tree(
          <>
            <EditorPage />
            <RouterLink href="/app/orders" replace scroll={false} testId="host-link">
              列表
            </RouterLink>
          </>,
        )}
      </EasyRouterProvider>,
    );
    await press("host-link");
    await press("guard-leave");
    expect(navigate).toHaveBeenCalledWith(abs("/app/orders"), { replace: true, scroll: false });
  });

  it("组件 renderLink 的参数里带着标记(ListRow replace):宿主展开到 <a> 即可", async () => {
    view = await mount(
      tree(
        <>
          <EditorPage />
          <ListRow
            title="订单 7"
            href="/app/orders"
            replace
            renderLink={({ replace: _replace, scroll: _scroll, prefetch: _prefetch, ...anchor }) => <a {...anchor} data-test-id="row-link" />}
          />
        </>,
      ),
    );
    await press("row-link");
    await press("guard-leave");
    expect(navigate).toHaveBeenCalledWith(abs("/app/orders"), { replace: true });
  });

  it("底栏自定义 renderLink:参数带上标记,prefetch 缺省 false;展开到 <a> 后守卫照样 replace", async () => {
    const received: LinkRenderArgs[] = [];
    view = await mount(
      tree(
        <>
          <EditorPage />
          <BottomTabBar
            activeKey="home"
            items={[{ key: "orders", href: "/app/orders", label: "订单", replace: true, scroll: false }]}
            renderLink={(args) => {
              received.push(args);
              const { testId, active: _active, prefetch: _prefetch, replace: _replace, scroll: _scroll, children, ...anchor } = args;
              return <a {...anchor} data-test-id="tab-orders">{children}</a>;
            }}
          />
        </>,
      ),
    );
    expect(received.at(-1)).toMatchObject({ prefetch: false, replace: true, scroll: false, "data-nav-replace": "", "data-nav-scroll": "false" });
    await press("tab-orders");
    await press("guard-leave");
    expect(navigate).toHaveBeenCalledWith(abs("/app/orders"), { replace: true, scroll: false });
  });
});
