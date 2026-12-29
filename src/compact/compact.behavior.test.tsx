// @vitest-environment happy-dom
/**
 * 用户风险:手机 H5 自写 `fixed bottom-0` 底栏遮住最后一行内容 / 吸底操作条;窗口滚动让 iOS 地址栏抖动;
 * 底栏格子太小点不中;当前页看不出来;底栏常驻链接在首屏把整站预取一遍。
 * 这里钉住:外框一屏高、全宽 main 自己滚动、居中内容列是工作区、底栏在文档流里、安全区只算一次、
 * 嵌套在其它外壳里时不抢工作区也不多出 main;底栏等宽 ≥44px、当前项 aria-current、
 * 缺省不预取、聚焦 / 按下时回调宿主预取、角标只给计数且有读屏文案。
 */
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MOTION_DOM_ATTRIBUTE, MotionPolicy, useMotionLevel } from "../motion-policy";
import { EasyRouterProvider, type RouterLinkProps } from "../router";
import { WORKSPACE_CLASS, WorkspaceOwnerScope } from "../shell/workspace";
import { NavIntentProvider } from "../shell/nav-intent-context";
import { BOTTOM_TAB_BAR_LABEL_CATALOG, BottomTabBar, COMPACT_CHROME_BOTTOM_VAR, CompactAppFrame, type BottomTabItem } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.documentElement.removeAttribute(MOTION_DOM_ATTRIBUTE);
});

async function render(node: ReactNode): Promise<HTMLElement> {
  view = await mount(node);
  return view.host;
}

const ITEMS: readonly BottomTabItem[] = [
  { key: "home", href: "/m", label: "首页" },
  { key: "todo", href: "/m/todo", label: "待办", badge: 3, badgeLabel: "3 条待处理" },
  { key: "me", href: "/m/me", label: "我的" },
];

function frameOf(host: HTMLElement): HTMLElement {
  return host.querySelector<HTMLElement>('[data-part="compact-app-frame"]')!;
}

describe("CompactAppFrame 结构", () => {
  it("外框一屏高;main 是全宽滚动区,内容列居中限宽且是工作区", async () => {
    const host = await render(<CompactAppFrame testId="frame">内容</CompactAppFrame>);
    const frame = byTestId(host, "frame");
    expect(frame.className).toContain("h-dvh");
    expect(frame.className).toContain("overflow-hidden");
    const main = frame.querySelector("main")!;
    expect(main.getAttribute("data-test-id")).toBe("frame-main");
    expect(main.className).toContain("overflow-y-auto");
    expect(main.className).toContain("w-full");
    expect(main.className).not.toMatch(/max-w-/);
    expect(main.classList.contains(WORKSPACE_CLASS)).toBe(false);
    expect(main.className).toContain("[--app-shell-main-pb:16px]");
    const column = main.querySelector<HTMLElement>('[data-part="compact-column"]')!;
    expect(column.classList.contains(WORKSPACE_CLASS)).toBe(true);
    expect(column.className).toContain("max-w-xl");
    expect(column.className).toContain("mx-auto");
    expect(column.className).toContain("[--app-shell-main-px:16px]");
    expect(column.textContent).toBe("内容");
  });

  it("无底栏时底部 chrome 变量为 0;有底栏时底栏是根的最后一个子节点且不是 fixed", async () => {
    const host = await render(<CompactAppFrame>内容</CompactAppFrame>);
    expect(frameOf(host).className).toContain("[--easy-chrome-bottom:0px]");
    await view!.rerender(<CompactAppFrame tabBar={<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />}>内容</CompactAppFrame>);
    const frame = frameOf(host);
    expect(frame.className).toContain(COMPACT_CHROME_BOTTOM_VAR);
    expect(frame.className).toContain("env(safe-area-inset-bottom)");
    const bar = frame.lastElementChild as HTMLElement;
    expect(bar.getAttribute("data-test-id")).toBe("tabs");
    expect(bar.className).toContain("shrink-0");
    expect(bar.className).not.toMatch(/\bfixed\b|\babsolute\b/);
  });

  it("安全区只算一次:底栏用 easy-safe-bottom,有底栏时 main 内把安全区令牌归零", async () => {
    const host = await render(<CompactAppFrame>内容</CompactAppFrame>);
    expect(host.querySelector("main")!.className).not.toContain("--easy-safe-bottom-inset");
    await view!.rerender(<CompactAppFrame tabBar={<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />}>内容</CompactAppFrame>);
    expect(host.querySelector("main")!.className).toContain("[--easy-safe-bottom-inset:0px]");
    const bar = byTestId(host, "tabs");
    expect(bar.className).toContain("easy-safe-bottom");
    expect(bar.className).not.toContain("env(");
  });

  it("maxWidth 切换内容列宽度,框内底栏跟随", async () => {
    const host = await render(
      <CompactAppFrame maxWidth="full" tabBar={<BottomTabBar items={ITEMS} activeKey="home" testId="tabs" />}>
        内容
      </CompactAppFrame>,
    );
    const column = host.querySelector<HTMLElement>('[data-part="compact-column"]')!;
    expect(column.className).toContain("max-w-none");
    expect(column.className).not.toContain("max-w-xl");
    expect(byTestId(host, "tabs").querySelector("ul")!.className).toContain("max-w-none");
  });

  it("mainRef 拿到全宽滚动的 main 节点", async () => {
    const ref = { current: null as HTMLElement | null };
    await render(<CompactAppFrame mainRef={ref}>内容</CompactAppFrame>);
    expect(ref.current?.tagName).toBe("MAIN");
    expect(ref.current?.getAttribute("data-part")).toBe("compact-main");
  });
});

describe("CompactAppFrame 动效档位", () => {
  it("动效档位与 AppShell 一致:无外层为 default,可改,页面内层 Policy 仍就近优先", async () => {
    let inner = "";
    function Probe() {
      inner = useMotionLevel();
      return null;
    }
    const host = await render(
      <CompactAppFrame>
        <Probe />
      </CompactAppFrame>,
    );
    expect(frameOf(host).getAttribute("data-easy-motion")).toBe("default");
    expect(inner).toBe("default");
    await view!.rerender(
      <CompactAppFrame motionLevel="none">
        <MotionPolicy level="default">
          <Probe />
        </MotionPolicy>
      </CompactAppFrame>,
    );
    expect(frameOf(host).getAttribute("data-easy-motion")).toBe("none");
    expect(inner).toBe("default");
  });

  it("省略 motionLevel 时沿用外层 Policy(外层 none 生效),显式值优先", async () => {
    let inner = "";
    function Probe() {
      inner = useMotionLevel();
      return null;
    }
    const host = await render(
      <MotionPolicy level="none">
        <CompactAppFrame>
          <Probe />
        </CompactAppFrame>
      </MotionPolicy>,
    );
    expect(frameOf(host).getAttribute("data-easy-motion")).toBe("none");
    expect(inner).toBe("none");
    await view!.rerender(
      <MotionPolicy level="none">
        <CompactAppFrame motionLevel="subtle">
          <Probe />
        </CompactAppFrame>
      </MotionPolicy>,
    );
    expect(frameOf(host).getAttribute("data-easy-motion")).toBe("subtle");
    expect(inner).toBe("subtle");
  });

});

describe("CompactAppFrame 嵌套在其它外壳 / 外框里", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("滚动区降级为 div、内容列不登记工作区", async () => {
    const observed: Element[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(target: Element) {
          observed.push(target);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const host = await render(
      <CompactAppFrame testId="outer">
        <CompactAppFrame testId="inner">内容</CompactAppFrame>
      </CompactAppFrame>,
    );
    expect(host.querySelectorAll("main")).toHaveLength(1);
    expect(byTestId(host, "inner").querySelector('[data-part="compact-main"]')!.tagName).toBe("DIV");
    expect(observed).toHaveLength(1);
    expect(observed[0]).toBe(byTestId(host, "outer").querySelector('[data-part="compact-column"]'));
  });

  it("在 WorkspaceOwnerScope(AppShell 的 main 内)之下同样降级", async () => {
    const host = await render(
      <WorkspaceOwnerScope>
        <CompactAppFrame>内容</CompactAppFrame>
      </WorkspaceOwnerScope>,
    );
    expect(host.querySelector("main")).toBeNull();
  });
});

describe("BottomTabBar", () => {
  it("等宽格、≥44px、当前项 aria-current + 链接档主色(nav-active)", async () => {
    const host = await render(<BottomTabBar items={ITEMS} activeKey="todo" testId="tabs" />);
    const nav = byTestId(host, "tabs");
    expect(nav.tagName).toBe("NAV");
    expect(nav.getAttribute("aria-label")).toBe(BOTTOM_TAB_BAR_LABEL_CATALOG["zh-CN"].navLabel);
    for (const li of nav.querySelectorAll("li")) expect(li.className).toContain("flex-1");
    const active = byTestId(host, "tabs-todo");
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.className).toContain("text-nav-active");
    expect(active.className).toContain("before:bg-nav-active");
    expect(active.className).not.toContain("action-ink");
    expect(active.className).toContain("h-(--easy-bottom-nav-cell)");
    expect(active.className).toContain("easy-hit");
    const idle = byTestId(host, "tabs-home");
    expect(idle.getAttribute("aria-current")).toBeNull();
    expect(idle.className).toContain("text-ink-soft");
  });

  it("英文文案与 labels 覆盖", async () => {
    const host = await render(<BottomTabBar items={ITEMS} activeKey={null} locale="en" testId="tabs" />);
    expect(byTestId(host, "tabs").getAttribute("aria-label")).toBe("Bottom navigation");
    await view!.rerender(<BottomTabBar items={ITEMS} activeKey={null} labels={{ navLabel: "应用导航" }} testId="tabs" />);
    expect(byTestId(host, "tabs").getAttribute("aria-label")).toBe("应用导航");
  });

  it("计数角标 aria-hidden 并带读屏文案;0 不显示", async () => {
    const items: BottomTabItem[] = [...ITEMS, { key: "msg", href: "/m/msg", label: "消息", badge: 0 }];
    const host = await render(<BottomTabBar items={items} activeKey="home" testId="tabs" />);
    const todo = byTestId(host, "tabs-todo");
    const pill = todo.querySelector("[data-nav-badge]")!;
    expect(pill.textContent).toBe("3");
    expect(pill.getAttribute("aria-hidden")).toBe("true");
    expect(todo.querySelector(".sr-only")?.textContent).toContain("3 条待处理");
    expect(byTestId(host, "tabs-msg").querySelector("[data-nav-badge]")).toBeNull();
  });

  it("角标不叠字:纯文字项排在文字右侧行内,有图标项挂在图标右上角", async () => {
    const items: BottomTabItem[] = [
      ...ITEMS,
      { key: "msg", href: "/m/msg", label: "消息", icon: <svg />, badge: 5 },
    ];
    const host = await render(<BottomTabBar items={items} activeKey="home" testId="tabs" />);
    const textPill = byTestId(host, "tabs-todo").querySelector("[data-nav-badge]")!;
    expect(textPill.className).not.toContain("absolute");
    expect(textPill.previousElementSibling?.textContent).toBe("待办");
    expect(textPill.parentElement!.className).toContain("items-center");
    expect(textPill.parentElement!.className).not.toContain("flex-col");
    const iconPill = byTestId(host, "tabs-msg").querySelector("[data-nav-badge]")!;
    expect(iconPill.closest('[data-part="bottom-tab-icon"]')).not.toBeNull();
    expect(iconPill.className).toContain("absolute");
  });

});

describe("BottomTabBar 路由与意图", () => {
  it("走路由层 Link:缺省 prefetch=false,项可显式开启", async () => {
    const seen: RouterLinkProps[] = [];
    function HostLink(props: RouterLinkProps) {
      seen.push(props);
      return (
        <a href={props.href} className={props.className} data-test-id={props.testId} aria-current={props["aria-current"]}>
          {props.children}
        </a>
      );
    }
    const items: BottomTabItem[] = [ITEMS[0], { ...ITEMS[2], prefetch: true }];
    await render(
      <EasyRouterProvider router={{ Link: HostLink }}>
        <BottomTabBar items={items} activeKey="home" />
      </EasyRouterProvider>,
    );
    expect(seen.find((p) => p.href === "/m")?.prefetch).toBe(false);
    expect(seen.find((p) => p.href === "/m/me")?.prefetch).toBe(true);
    expect(seen.find((p) => p.href === "/m")?.["data-part"]).toBe("bottom-tab-link");
  });

  it("意图通道:普通左键点击记意图一次,⌘ / 中键不记;链接移入 / 聚焦预取(一次接触一次);不可用项什么也不触发", async () => {
    const onIntent = vi.fn();
    const onPrefetch = vi.fn();
    const items: BottomTabItem[] = [ITEMS[0], { key: "off", href: "/m/off", label: "停用", disabled: true }];
    const host = await render(
      <NavIntentProvider onIntent={onIntent} onPrefetch={onPrefetch}>
        <BottomTabBar items={items} activeKey="home" testId="tabs" />
      </NavIntentProvider>,
    );
    const link = byTestId(host, "tabs-home");
    // 别让 happy-dom 真去导航:冒泡到 document 再拦。
    const swallow = (event: Event) => event.preventDefault();
    document.addEventListener("click", swallow);
    try {
      await act(async () => {
        // 点按:指针移入 + 聚焦是同一次接触,只预取一次。
        link.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "touch", relatedTarget: null }));
        link.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      });
      expect(onPrefetch).toHaveBeenCalledTimes(1);
      expect(onPrefetch).toHaveBeenCalledWith("/m");
      expect(onIntent).not.toHaveBeenCalled();
      await act(async () => {
        link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, metaKey: true }));
        link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 1 }));
      });
      expect(onIntent).not.toHaveBeenCalled();
      await act(async () => {
        link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
      });
      expect(onIntent).toHaveBeenCalledWith("/m");
      const off = byTestId(host, "tabs-off");
      expect(off.tagName).toBe("SPAN");
      expect(off.getAttribute("aria-disabled")).toBe("true");
      await act(async () => {
        off.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        off.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
      });
      expect(onPrefetch).toHaveBeenCalledTimes(1);
      expect(onIntent).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener("click", swallow);
    }
  });

  it("renderLink 覆盖拿到 active 与 href", async () => {
    const renderLink = vi.fn((args: { href: string; active?: boolean; testId?: string; children?: ReactNode }) => (
      <button type="button" data-test-id={args.testId} data-active={args.active ? "yes" : "no"}>
        {args.children}
      </button>
    ));
    const host = await render(<BottomTabBar items={ITEMS} activeKey="me" renderLink={renderLink} testId="tabs" />);
    expect(renderLink).toHaveBeenCalledTimes(3);
    expect(byTestId(host, "tabs-me").getAttribute("data-active")).toBe("yes");
  });
});
