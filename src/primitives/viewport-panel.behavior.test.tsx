// @vitest-environment happy-dom
/**
 * 用户风险:常驻浮窗被拖出主区(压住页眉按钮、钻到页脚下面)就再也拖不回来;
 * 键盘用户挪不动它;刷新同一会话后位置丢了,或一条坏存档把它甩出屏幕;
 * 想点拖柄行里的「收起」却拖起了面板。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ViewportPanel, type ViewportPanelProps } from "./viewport-panel";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "test-panel";
const PANEL = { width: 300, height: 200 };
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

beforeEach(() => {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1024 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 768 });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.dataset.part !== "viewport-panel") return new DOMRect(0, 0, 0, 0);
    return new DOMRect(Number.parseFloat(this.style.left) || 0, Number.parseFloat(this.style.top) || 0, PANEL.width, PANEL.height);
  });
  installReducedMotion(false);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  window.sessionStorage.clear();
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

async function open(props: Partial<ViewportPanelProps> = {}): Promise<HTMLElement> {
  view = await mount(
    <ViewportPanel storageKey={KEY} testId="panel" bar={<button data-test-id="collapse">收起</button>} {...props}>
      <p>正文</p>
    </ViewportPanel>,
  );
  await settle(40);
  return byTestId(document.body, "panel");
}

function pointer(element: Element, type: string, x: number, y: number) {
  element.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0, pointerId: 1 }));
}

async function key(element: Element, name: string) {
  await act(async () => {
    element.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
}

describe("ViewportPanel", () => {
  it("挂到 body 下,量到之后停在右下(视口 1024×768,边距 8px)", async () => {
    const panel = await open();
    expect(panel.parentElement).toBe(document.body);
    expect(panel.className).toContain("fixed");
    expect(panel.style.visibility).toBe("");
    expect(panel.style.left).toBe("716px");
    expect(panel.style.top).toBe("560px");
    expect(byTestId(panel, "panel-grip").getAttribute("aria-label")).toBe("移动面板");
  });

  it("把手上 ← 换到左边并写会话;↑ 离开底边 24px", async () => {
    const panel = await open();
    const grip = byTestId(panel, "panel-grip");
    await key(grip, "ArrowLeft");
    expect(panel.style.left).toBe("8px");
    expect(JSON.parse(window.sessionStorage.getItem(KEY) ?? "null")).toEqual({ x: "left", y: "bottom" });
    await key(grip, "ArrowUp");
    expect(panel.style.top).toBe("536px");
    expect(JSON.parse(window.sessionStorage.getItem(KEY) ?? "null")).toEqual({ x: "left", y: 536 });
  });

  it("按会话存档恢复停靠;坏存档回落到缺省停靠", async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ x: "left", y: 120 }));
    let panel = await open();
    expect(panel.style.left).toBe("8px");
    expect(panel.style.top).toBe("120px");
    await view?.unmount();
    window.sessionStorage.setItem(KEY, '{"x":"up"}');
    panel = await open();
    expect(panel.style.left).toBe("716px");
  });

  it("拖动夹在可用区域内,松手吸到近边并存档", async () => {
    const panel = await open();
    const bar = byTestId(panel, "panel-bar");
    await act(async () => pointer(bar, "pointerdown", 800, 600));
    expect(panel.dataset.dragging).toBe("true");
    await act(async () => pointer(bar, "pointermove", -500, -500));
    expect(panel.style.left).toBe("8px");
    expect(panel.style.top).toBe("8px");
    expect(panel.style.transition).toBe("none");
    await act(async () => pointer(bar, "pointerup", -500, -500));
    expect(panel.dataset.dragging).toBeUndefined();
    expect(JSON.parse(window.sessionStorage.getItem(KEY) ?? "null")).toEqual({ x: "left", y: 8 });
  });

  it("从拖柄行里的按钮上按下不起拖", async () => {
    const panel = await open();
    await act(async () => pointer(byTestId(panel, "collapse"), "pointerdown", 800, 600));
    expect(panel.dataset.dragging).toBeUndefined();
  });

  it("getBounds 收窄纵向范围:贴底停在主区下沿之上", async () => {
    const panel = await open({ getBounds: () => ({ viewport: { width: 1024, height: 768 }, frame: { top: 100, bottom: 700 } }) });
    expect(panel.style.top).toBe(`${700 - 8 - PANEL.height}px`);
    expect(panel.style.maxHeight).toBe(`${700 - 8 - 108}px`);
  });

  it("键盘换边带过渡;减少动效时直接落位", async () => {
    let panel = await open();
    await key(byTestId(panel, "panel-grip"), "ArrowLeft");
    expect(panel.style.transition).toContain("left 200ms");
    await view?.unmount();
    view = null;
    installReducedMotion(true);
    panel = await open();
    await key(byTestId(panel, "panel-grip"), "ArrowRight");
    expect(panel.style.transition).toBe("none");
  });

  it("面板尺寸变化时直接重排,不拆掉重建 resize / scroll 监听", async () => {
    const observers: Array<{ callback: ResizeObserverCallback; targets: Element[] }> = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        private readonly record: { callback: ResizeObserverCallback; targets: Element[] };
        constructor(callback: ResizeObserverCallback) {
          this.record = { callback, targets: [] };
          observers.push(this.record);
        }
        observe(target: Element) {
          this.record.targets.push(target);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    try {
      const panel = await open();
      expect(panel.style.top).toBe("560px");
      const added = vi.spyOn(window, "addEventListener");
      const removed = vi.spyOn(window, "removeEventListener");
      const grown = { target: panel, contentRect: { width: 300, height: 260 }, borderBoxSize: [{ inlineSize: 300, blockSize: 260 }] };
      await act(async () => {
        for (const o of observers) if (o.targets.includes(panel)) o.callback([grown as unknown as ResizeObserverEntry], {} as ResizeObserver);
      });
      expect(panel.style.top).toBe("500px");
      const listenerTypes = (spy: typeof added) => spy.mock.calls.map(([type]) => type);
      expect(listenerTypes(added)).not.toContain("resize");
      expect(listenerTypes(removed)).not.toContain("scroll");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("停靠与尺寸经 onLayoutChange 报给宿主,根节点标 data-dock-x / data-dock-bottom", async () => {
    const onLayoutChange = vi.fn();
    const panel = await open({ onLayoutChange });
    expect(onLayoutChange).toHaveBeenLastCalledWith({ dock: { x: "right", y: "bottom" }, size: PANEL });
    expect(panel.dataset.dockX).toBe("right");
    expect(panel.dataset.dockBottom).toBe("true");
    const calls = onLayoutChange.mock.calls.length;
    await key(byTestId(panel, "panel-grip"), "ArrowLeft");
    expect(onLayoutChange.mock.calls.length).toBe(calls + 1);
    expect(onLayoutChange).toHaveBeenLastCalledWith({ dock: { x: "left", y: "bottom" }, size: PANEL });
    expect(panel.dataset.dockX).toBe("left");
    await key(byTestId(panel, "panel-grip"), "ArrowUp");
    expect(panel.dataset.dockBottom).toBeUndefined();
  });
});
