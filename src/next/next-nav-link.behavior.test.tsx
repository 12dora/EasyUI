// @vitest-environment happy-dom
/**
 * 用户风险:侧栏链接一坏 —— 悬停 / 聚焦不再预取(点下去才开始加载),或又退回进入视口逐个预取;
 * 宿主接管预取(onPrefetch)后同一次悬停打两次请求;单独使用(宿主自建导航)时既不预取也不记意图;
 * 宿主拦下的点击(未保存提示)仍记了意图;`testId` 落不到 `data-test-id`,e2e 定位不到。
 * 意图判断细节(修饰键 / 中键 / 去重)见 shell/nav-intent-context.behavior.test.tsx。
 *
 * next/link、next/navigation 用替身:只验接线。
 */
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EasyRouterProvider } from "../router/router";
import { NavIntentProvider } from "../shell/nav-intent-context";
import type { RenderNavLink } from "../shell/nav-model";

const LINK_ONLY_PROPS = ["prefetch", "scroll", "replace"];
const prefetchCalls: string[] = [];
const linkProps: Array<Record<string, unknown>> = [];

const pushCalls: string[] = [];
const CURRENT_PATH = "/app/home";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    prefetch: (href: string) => prefetchCalls.push(href),
    push: (href: string) => pushCalls.push(href),
    replace: (href: string) => pushCalls.push(href),
  }),
  usePathname: () => CURRENT_PATH,
  useSearchParams: () => new URLSearchParams(),
}));
// 替身 Next Link:记下收到的属性,事件原样落到 <a>(阻止 happy-dom 真的导航);`data-next-link` 标出走了 next/link。
vi.mock("next/link", () => ({
  default: (props: { href: string; children?: ReactNode } & Record<string, unknown>) => {
    linkProps.push(props);
    const anchor = Object.fromEntries(Object.entries(props).filter(([key]) => !LINK_ONLY_PROPS.includes(key)));
    return <a {...anchor} data-next-link="true" />;
  },
}));

const { NextNavLink, renderNextNavLink } = await import("./next-nav-link");
const { useNextEasyRouter } = await import("./next-router");

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  prefetchCalls.length = 0;
  linkProps.length = 0;
  pushCalls.length = 0;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(node: ReactNode) {
  act(() => root.render(node));
  return container.querySelector("a") as HTMLAnchorElement;
}

function pointer(target: Element, type: "pointerover" | "pointerout"): void {
  // React 的 onPointerEnter / onPointerLeave 由冒泡的 pointerover / pointerout 合成。
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse", relatedTarget: null }));
}

function click(anchor: HTMLAnchorElement, init: MouseEventInit = {}): MouseEvent {
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  // 事件冒泡过 React 根之后再拦下,别让 happy-dom 真去导航(早拦会让 React 看到 defaultPrevented)。
  document.addEventListener("click", (e) => e.preventDefault(), { once: true });
  act(() => {
    anchor.dispatchEvent(event);
  });
  return event;
}

describe("NextNavLink 点击", () => {
  it("每次点击都调 onNavigate(关抽屉),修饰键点击也调", () => {
    const navigations: number[] = [];
    const anchor = render(
      <NextNavLink href="/app/orders" onNavigate={() => navigations.push(1)}>
        订单
      </NextNavLink>,
    );
    click(anchor);
    click(anchor, { metaKey: true });
    expect(navigations).toEqual([1, 1]);
  });

  it("不传 onNavigate 也不抛", () => {
    const anchor = render(<NextNavLink href="/a">甲</NextNavLink>);
    expect(() => click(anchor)).not.toThrow();
  });
});

describe("NextNavLink 渲染与预取", () => {
  it("testId → data-test-id,选中项写 aria-current,className 透传", () => {
    const anchor = render(
      <NextNavLink href="/app/orders" testId="nav-orders" active className="item">
        订单
      </NextNavLink>,
    );
    expect(anchor.getAttribute("data-test-id")).toBe("nav-orders");
    expect(anchor.getAttribute("aria-current")).toBe("page");
    expect(anchor.className).toBe("item");
    expect(anchor.hasAttribute("testid")).toBe(false);
  });

  it("非选中项不写 aria-current", () => {
    const anchor = render(<NextNavLink href="/a">甲</NextNavLink>);
    expect(anchor.hasAttribute("aria-current")).toBe(false);
  });

  it("移入 / 聚焦才预取,同一次接触只预取一次;Link 自己 prefetch=false;不再挂 onTouchStart", () => {
    const anchor = render(<NextNavLink href="/app/orders">订单</NextNavLink>);
    expect(linkProps[0]?.prefetch).toBe(false);
    expect(linkProps[0]?.onTouchStart).toBeUndefined();
    expect(prefetchCalls).toEqual([]);
    act(() => {
      pointer(anchor, "pointerover");
      anchor.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(prefetchCalls).toEqual(["/app/orders"]);
  });

  it("intentPrefetch=false:不做意图预取,prefetch 属性交给 Link", () => {
    render(
      <NextNavLink href="/a" intentPrefetch={false} prefetch>
        甲
      </NextNavLink>,
    );
    const props = linkProps.at(-1) as { prefetch: unknown; onPointerEnter: unknown; onFocus: unknown };
    expect(props.prefetch).toBe(true);
    expect(props.onPointerEnter).toBeUndefined();
    expect(props.onFocus).toBeUndefined();
  });

  it("scroll / replace / target / rel 转交给 Link", () => {
    render(
      <NextNavLink href="/a" scroll={false} replace target="_blank" rel="noopener">
        甲
      </NextNavLink>,
    );
    expect(linkProps.at(-1)).toMatchObject({ scroll: false, replace: true, target: "_blank", rel: "noopener" });
  });

  it("replace / scroll={false} 同时写成 DOM 上的 data-nav-*(未保存守卫拦下点击后据此重新跳转);没给时不写", () => {
    const anchor = render(
      <NextNavLink href="/a" scroll={false} replace>
        甲
      </NextNavLink>,
    );
    expect(anchor.getAttribute("data-nav-replace")).toBe("");
    expect(anchor.getAttribute("data-nav-scroll")).toBe("false");
    const plain = render(<NextNavLink href="/b" scroll>乙</NextNavLink>);
    expect(plain.hasAttribute("data-nav-replace")).toBe(false);
    expect(plain.hasAttribute("data-nav-scroll")).toBe(false);
  });
});

describe("NavIntentProvider 下单独使用(宿主自建导航)", () => {
  it("给了 onPrefetch:移入 / 聚焦交给宿主预取(一次接触一次),链接不再自己 router.prefetch", () => {
    const onPrefetch = vi.fn();
    const anchor = render(
      <NavIntentProvider onPrefetch={onPrefetch}>
        <NextNavLink href="/app/orders">订单</NextNavLink>
      </NavIntentProvider>,
    );
    expect(linkProps.at(-1)?.prefetch).toBe(false);
    act(() => {
      pointer(anchor, "pointerover");
      anchor.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    expect(onPrefetch).toHaveBeenCalledWith("/app/orders");
    expect(prefetchCalls).toEqual([]);
  });

  it("只给 onIntent:链接按缺省自己 router.prefetch", () => {
    const anchor = render(
      <NavIntentProvider onIntent={() => undefined}>
        <NextNavLink href="/app/orders">订单</NextNavLink>
      </NavIntentProvider>,
    );
    act(() => pointer(anchor, "pointerover"));
    expect(prefetchCalls).toEqual(["/app/orders"]);
  });

  it("普通点击记意图一次;⌘ 点击、target=_blank、下载链接不记", () => {
    const onIntent = vi.fn();
    const anchor = render(
      <NavIntentProvider onIntent={onIntent}>
        <NextNavLink href="/app/orders">订单</NextNavLink>
      </NavIntentProvider>,
    );
    click(anchor, { metaKey: true });
    expect(onIntent).not.toHaveBeenCalled();
    click(anchor);
    expect(onIntent).toHaveBeenCalledTimes(1);
    expect(onIntent).toHaveBeenCalledWith("/app/orders");

    const blank = render(
      <NavIntentProvider onIntent={onIntent}>
        <NextNavLink href="/files/a" target="_blank">
          甲
        </NextNavLink>
        <NextNavLink href="/files/b" download>
          乙
        </NextNavLink>
      </NavIntentProvider>,
    );
    click(blank);
    click(container.querySelectorAll("a")[1] as HTMLAnchorElement);
    expect(onIntent).toHaveBeenCalledTimes(1);
  });

  it("拦截:onNavigate 里先 preventDefault 的点击不记意图", () => {
    const onIntent = vi.fn();
    const anchor = render(
      <NavIntentProvider onIntent={onIntent}>
        <NextNavLink href="/app/orders" onNavigate={(event) => event.preventDefault()}>
          订单
        </NextNavLink>
      </NavIntentProvider>,
    );
    click(anchor);
    expect(onIntent).not.toHaveBeenCalled();
  });
});

describe("renderNextNavLink", () => {
  it("模块级常量,满足 RenderNavLink:转交 testId / 链接行为字段,点击调 onNavigate", () => {
    const navigations: number[] = [];
    const renderLink: RenderNavLink = renderNextNavLink;
    const anchor = render(
      <>
        {renderLink({
          href: "/app/customers",
          active: true,
          className: "item",
          testId: "nav-customers",
          scroll: false,
          onNavigate: () => navigations.push(1),
          children: "客户",
        })}
      </>,
    );
    expect(anchor.getAttribute("data-test-id")).toBe("nav-customers");
    expect(anchor.getAttribute("aria-current")).toBe("page");
    expect(linkProps.at(-1)).toMatchObject({ scroll: false, prefetch: false });
    click(anchor);
    expect(navigations).toEqual([1]);
  });
});

/** 整页加载规则:进 /app/rules 一律整页加载(目标页 CSP 不同)。模块级常量,适配器 Link 身份稳定。 */
const fullLoadIntoRules = (_from: string, to: string) => to.startsWith("/app/rules");

function WithNextRouter({ children }: { children: ReactNode }) {
  const router = useNextEasyRouter({ fullLoad: fullLoadIntoRules });
  return <EasyRouterProvider router={router}>{children}</EasyRouterProvider>;
}

describe("整页加载规则(与 NavIntentLink 同一机制:路由适配器的 Link)", () => {
  function renderPair(onIntent: (href: string) => void) {
    render(
      <WithNextRouter>
        <NavIntentProvider onIntent={onIntent}>
          <NextNavLink href="/app/rules/r-1" testId="nav-rules">规则</NextNavLink>
          <NextNavLink href="/app/orders" testId="nav-orders">订单</NextNavLink>
        </NavIntentProvider>
      </WithNextRouter>,
    );
    const byId = (id: string) => container.querySelector(`[data-test-id='${id}']`) as HTMLAnchorElement;
    return { rules: byId("nav-rules"), orders: byId("nav-orders") };
  }

  it("命中 fullLoad:原生 <a>(不经 next/link)、点击记意图、不客户端跳转、移入不做 RSC 预取", () => {
    const onIntent = vi.fn();
    const { rules } = renderPair(onIntent);
    expect(rules.getAttribute("href")).toBe("/app/rules/r-1");
    expect(rules.hasAttribute("data-next-link")).toBe(false);
    expect(linkProps.some((props) => props.href === "/app/rules/r-1")).toBe(false);
    act(() => pointer(rules, "pointerover"));
    expect(prefetchCalls).toEqual([]);
    click(rules);
    expect(onIntent).toHaveBeenCalledWith("/app/rules/r-1");
    expect(pushCalls).toEqual([]);
  });

  it("普通路由:仍走 next/link(prefetch=false + 意图预取),点击记意图", () => {
    const onIntent = vi.fn();
    const { orders } = renderPair(onIntent);
    expect(orders.getAttribute("data-next-link")).toBe("true");
    expect(linkProps.find((props) => props.href === "/app/orders")?.prefetch).toBe(false);
    act(() => pointer(orders, "pointerover"));
    expect(prefetchCalls).toEqual(["/app/orders"]);
    click(orders);
    expect(onIntent).toHaveBeenCalledWith("/app/orders");
  });

  it("onNavigate 拦下的整页加载点击:不记意图", () => {
    const onIntent = vi.fn();
    render(
      <WithNextRouter>
        <NavIntentProvider onIntent={onIntent}>
          <NextNavLink href="/app/rules" onNavigate={(event) => event.preventDefault()}>
            规则
          </NextNavLink>
        </NavIntentProvider>
      </WithNextRouter>,
    );
    click(container.querySelector("a") as HTMLAnchorElement);
    expect(onIntent).not.toHaveBeenCalled();
  });

  it("下载链接是原生 <a download>,不经 next/link", () => {
    const anchor = render(
      <NextNavLink href="/files/a.pdf" download="a.pdf" testId="dl">
        下载
      </NextNavLink>,
    );
    expect(anchor.getAttribute("download")).toBe("a.pdf");
    expect(anchor.getAttribute("data-test-id")).toBe("dl");
    expect(linkProps).toHaveLength(0);
  });
});
