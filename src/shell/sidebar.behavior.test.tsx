// @vitest-environment happy-dom
/**
 * 用户风险:侧栏收起 / 展开是每天都会碰的东西 —— 按钮状态不对读屏读错、刷新后记忆丢了、
 * 收起后底部用户菜单挂两份(弹层打开两次)、窄轨悬停窥视弹不出或关不掉、SSR 首屏先宽后窄地跳一下、
 * 快捷键提示水合不一致。这里逐条钉住 Sidebar 的外部行为(页脚槽 / 焦点 / 宽度动画 / 手机视口见 sidebar.more);状态存储本身见 sidebar-state 的测试。
 */
import { act } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { SidebarFooterVariant } from "./Sidebar";
import { NavIntentProvider } from "./nav-intent-context";
import { SIDEBAR_STORAGE_KEY } from "./sidebar-state";
import { aside, element, records, stubWideViewport } from "./sidebar.test-fixtures";
import { notifyWorkspaceResized } from "./workspace";

vi.mock("./workspace", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./workspace")>()),
  notifyWorkspaceResized: vi.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function storeCollapsed(value: { wide?: boolean; narrow?: boolean }): void {
  window.localStorage.setItem(SIDEBAR_STORAGE_KEY, JSON.stringify(value));
}

function storedCollapsed(): unknown {
  return JSON.parse(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) ?? "null");
}

async function pointerEnter(target: Element): Promise<void> {
  // React 的 onPointerEnter 由冒泡的 pointerover 合成。
  const Ctor = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
  await act(async () => {
    target.dispatchEvent(new Ctor("pointerover", { bubbles: true, relatedTarget: null }));
  });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
}

let view: MountedView | null = null;

beforeEach(() => {
  stubWideViewport();
  vi.mocked(notifyWorkspaceResized).mockClear();
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.useRealTimers();
  window.localStorage.removeItem(SIDEBAR_STORAGE_KEY);
});

describe("Sidebar 展开态", () => {
  it("头部放品牌,底部放 renderFooter('sidebar'),宽档默认展开", async () => {
    const renderFooter = vi.fn((variant: SidebarFooterVariant) => <span data-test-id={`footer-${variant}`}>用户</span>);
    view = await mount(element({ renderFooter }));
    expect(aside(view.host).dataset.sidebarState).toBe("expanded");
    expect(byTestId(byTestId(view.host, "sidebar-header"), "brand").textContent).toBe("品牌");
    const slot = byTestId(view.host, "sidebar-footer");
    expect(slot.dataset.variant).toBe("sidebar");
    expect(byTestId(slot, "footer-sidebar")).toBeTruthy();
    expect(view.host.querySelector("[data-test-id='footer-rail']")).toBeNull();
    expect(renderFooter.mock.lastCall?.[0]).toBe("sidebar");
  });

  it("收起按钮:aria-expanded=true,title 带快捷键提示,可见文字里没有", async () => {
    view = await mount(element());
    const button = byTestId(view.host, "sidebar-collapse");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(button.getAttribute("aria-label")).toBe("收起侧栏");
    expect(button.getAttribute("title")).toMatch(/^收起侧栏 \((Ctrl\+|⌘)\\\)$/);
    expect(button.textContent).toBe("");
  });

  it("点收起 → 窄轨,记忆写进当前档;再点展开 → 恢复", async () => {
    view = await mount(element());
    await click(byTestId(view.host, "sidebar-collapse"));
    expect(aside(view.host).dataset.sidebarState).toBe("collapsed");
    expect(byTestId(view.host, "sidebar-expand").getAttribute("aria-expanded")).toBe("false");
    expect(storedCollapsed()).toEqual({ wide: true });

    await click(byTestId(view.host, "sidebar-expand"));
    expect(aside(view.host).dataset.sidebarState).toBe("expanded");
    expect(storedCollapsed()).toEqual({ wide: false });
  });

  it("Ctrl+\\ 切换", async () => {
    view = await mount(element());
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "\\", code: "Backslash", ctrlKey: true, bubbles: true }));
    });
    expect(aside(view.host).dataset.sidebarState).toBe("collapsed");
  });

  it("分区入口的指针移入 / 聚焦经意图通道预取分区首页(firstHref),同一次接触只一次", async () => {
    const onPrefetch = vi.fn();
    view = await mount(<NavIntentProvider onPrefetch={onPrefetch}>{element()}</NavIntentProvider>);
    const entry = byTestId(view.host, "nav-records");
    await pointerEnter(entry);
    expect(onPrefetch).toHaveBeenCalledWith(records.firstHref);
    await act(async () => {
      entry.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
    });
    expect(onPrefetch).toHaveBeenCalledTimes(1);
    await act(async () => {
      entry.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse", relatedTarget: null }));
      entry.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    await pointerEnter(entry);
    expect(onPrefetch).toHaveBeenCalledTimes(2);
  });

  it("自写 renderLink 的链接:外壳不在 <li> 上预取(预取归链接),点击仍经 onNavigate 记意图", async () => {
    const onPrefetch = vi.fn();
    const onIntent = vi.fn();
    view = await mount(
      <NavIntentProvider onPrefetch={onPrefetch} onIntent={onIntent}>
        {element()}
      </NavIntentProvider>,
    );
    const link = view.host.querySelector<HTMLAnchorElement>("a[href]") as HTMLAnchorElement;
    await pointerEnter(link);
    expect(onPrefetch).not.toHaveBeenCalled();
    await act(async () => {
      link.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(onIntent).toHaveBeenCalledTimes(1);
  });

  it("缺省文案取外壳文案目录;locale=en 换英文", async () => {
    view = await mount(element({ labels: undefined, locale: "en" }));
    expect(aside(view.host).querySelector("nav")?.getAttribute("aria-label")).toBe("Main navigation");
    expect(byTestId(view.host, "sidebar-collapse").getAttribute("aria-label")).toBe("Collapse sidebar");
  });

  it("不给 testId 时不写任何 data-test-id(侧栏本身与子部件)", async () => {
    view = await mount(element({ testId: undefined }));
    expect(view.host.querySelector("[data-test-id^='sidebar']")).toBeNull();
    expect(view.host.querySelector("aside")?.hasAttribute("data-test-id")).toBe(false);
  });
});

describe("Sidebar 收起态", () => {
  it("窄轨只挂 renderFooter('rail') 一份页脚", async () => {
    storeCollapsed({ wide: true });
    const renderFooter = vi.fn((variant: SidebarFooterVariant) => <span data-test-id={`footer-${variant}`}>用户</span>);
    view = await mount(element({ renderFooter }));
    expect(aside(view.host).dataset.sidebarState).toBe("collapsed");
    const slot = byTestId(view.host, "sidebar-footer");
    expect(slot.dataset.variant).toBe("rail");
    expect(byTestId(slot, "footer-rail")).toBeTruthy();
    expect(view.host.querySelector("[data-test-id='footer-sidebar']")).toBeNull();
    expect(view.host.querySelectorAll("[data-test-id='sidebar-footer']")).toHaveLength(1);
    expect(renderFooter.mock.lastCall?.[0]).toBe("rail");
  });

  it("隐藏的那一层是 inert", async () => {
    storeCollapsed({ wide: true });
    view = await mount(element());
    expect(byTestId(view.host, "sidebar-rail").hasAttribute("inert")).toBe(false);
    expect((aside(view.host).querySelector(".easy-sidebar-expanded") as HTMLElement).hasAttribute("inert")).toBe(true);
  });

  it("窄轨中段悬停 120ms 弹出窥视浮层,点链接即收回", async () => {
    storeCollapsed({ wide: true });
    vi.useFakeTimers();
    view = await mount(element());
    await pointerEnter(byTestId(view.host, "sidebar-rail-peek-zone"));
    await advance(100);
    expect(view.host.querySelector("[data-test-id='sidebar-peek']")).toBeNull();
    await advance(30);
    const peek = byTestId(view.host, "sidebar-peek");
    expect(byTestId(peek, "brand")).toBeTruthy();
    expect(byTestId(peek, "sidebar-peek-pin")).toBeTruthy();
    // 窥视浮层没有页脚
    expect(peek.querySelector("[data-test-id='sidebar-footer']")).toBeNull();

    await click(byTestId(peek, "nav-home"));
    expect(view.host.querySelector("[data-test-id='sidebar-peek']")).toBeNull();
  });

  it("Esc 收回窥视浮层", async () => {
    storeCollapsed({ wide: true });
    vi.useFakeTimers();
    view = await mount(element());
    await pointerEnter(byTestId(view.host, "sidebar-rail-peek-zone"));
    await advance(150);
    expect(byTestId(view.host, "sidebar-peek")).toBeTruthy();
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(view.host.querySelector("[data-test-id='sidebar-peek']")).toBeNull();
  });

  it("钉住按钮 = 展开侧栏", async () => {
    storeCollapsed({ wide: true });
    vi.useFakeTimers();
    view = await mount(element());
    await pointerEnter(byTestId(view.host, "sidebar-rail-peek-zone"));
    await advance(150);
    await click(byTestId(view.host, "sidebar-peek-pin"));
    expect(aside(view.host).dataset.sidebarState).toBe("expanded");
    expect(view.host.querySelector("[data-test-id='sidebar-peek']")).toBeNull();
  });
});

describe("Sidebar 服务端渲染", () => {
  it("水合前是 auto,交给 CSS 按视口画", () => {
    const html = renderToString(element());
    expect(html).toContain('data-sidebar-state="auto"');
    expect(html).not.toContain("data-ready");
  });

  describe("快捷键提示", () => {
    const originals = {
      platform: Object.getOwnPropertyDescriptor(navigator, "platform"),
      userAgentData: Object.getOwnPropertyDescriptor(navigator, "userAgentData"),
    };

    beforeEach(() => {
      Object.defineProperty(navigator, "platform", { configurable: true, value: "MacIntel" });
      Object.defineProperty(navigator, "userAgentData", { configurable: true, value: undefined });
    });

    afterEach(() => {
      for (const [name, desc] of Object.entries(originals)) {
        if (desc) Object.defineProperty(navigator, name, desc);
        else delete (navigator as unknown as Record<string, unknown>)[name];
      }
    });

    it("水合前固定 Ctrl+\\(与服务端一致),水合后才换成平台写法", async () => {
      const html = renderToString(element());
      expect(html).toContain('title="收起侧栏 (Ctrl+\\)"');
      expect(html).not.toContain("⌘");

      view = await mount(element());
      expect(byTestId(view.host, "sidebar-collapse").getAttribute("title")).toBe("收起侧栏 (⌘\\)");
    });
  });
});
