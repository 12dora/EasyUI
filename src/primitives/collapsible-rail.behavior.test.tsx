// @vitest-environment happy-dom
/**
 * 用户风险:停靠侧栏一开一合是整页布局的变化。展开没有动画(挂上就是满宽)会「啪」地一跳;
 * 收起立刻卸载则主区瞬间变宽、没有过渡;收起后若还能 Tab 进去,键盘用户会掉进看不见的面板。
 * 减少动态效果时又必须同步切换,否则留下一帧空条或一个看不见却还占着焦点的节点。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { COLLAPSIBLE_RAIL_MS, CollapsibleRail } from "./collapsible-rail";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

afterEach(async () => {
  vi.restoreAllMocks();
  await view?.unmount();
  view = null;
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

function rail(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>("[data-test-id='rail']");
}

function requireRail(): HTMLElement {
  const node = rail();
  if (!node) throw new Error("rail is not mounted");
  return node;
}

function Counter() {
  const [count, setCount] = useState(0);
  return (
    <button type="button" data-test-id="counter" onClick={() => setCount((value) => value + 1)}>
      {count}
    </button>
  );
}

function ui(open: boolean, extra: { keepMounted?: boolean; side?: "left" | "right"; motion?: "none" } = {}) {
  return (
    <CollapsibleRail open={open} width="22rem" as="aside" aria-label="侧栏" className="border-l" testId="rail" {...extra}>
      <Counter />
    </CollapsibleRail>
  );
}

async function dispatchTransitionEnd(target: Element, propertyName: string) {
  const event = new Event("transitionend", { bubbles: true });
  Object.defineProperty(event, "propertyName", { value: propertyName });
  await act(async () => {
    target.dispatchEvent(event);
  });
}

describe("CollapsibleRail", () => {
  it("展开:先以收起态挂上(inert),下一帧才翻成展开态,宽度过渡有起点", async () => {
    // happy-dom 的 rAF 走 setImmediate,act 收尾时可能已经跑掉;截住回调,手动推进那一帧。
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    view = await mount(ui(false));
    expect(rail()).toBeNull();

    await view.rerender(ui(true));
    const node = requireRail();
    expect(node.tagName).toBe("ASIDE");
    expect(node.classList.contains("easy-rail-closed")).toBe(true);
    expect(node.hasAttribute("inert")).toBe(true);
    expect(frames.length).toBeGreaterThan(0);

    await act(async () => {
      frames.splice(0).forEach((callback) => callback(0));
    });
    expect(node.classList.contains("easy-rail-open")).toBe(true);
    expect(node.classList.contains("easy-rail-closed")).toBe(false);
    expect(node.hasAttribute("inert")).toBe(false);
    expect(node.getAttribute("aria-hidden")).toBeNull();
    expect(node.getAttribute("data-open")).toBe("true");
  });

  it("首次以展开态挂载不播动画;宽度、停靠边与内容盒 class 落在正确的节点上", async () => {
    view = await mount(ui(true, { side: "left" }));
    const node = requireRail();
    expect(node.classList.contains("easy-rail-open")).toBe(true);
    expect(node.classList.contains("easy-rail-left")).toBe(true);
    expect(node.getAttribute("data-side")).toBe("left");
    expect(node.style.getPropertyValue("--easy-rail-width")).toBe("22rem");
    const inner = node.firstElementChild as HTMLElement;
    expect(inner.classList.contains("easy-rail-inner")).toBe(true);
    expect(inner.classList.contains("border-l")).toBe(true);
  });

  it("收起:退场期间仍在 DOM(inert + aria-hidden),过渡时长后卸载", async () => {
    view = await mount(ui(true));
    await view.rerender(ui(false));
    const node = requireRail();
    expect(node.classList.contains("easy-rail-closed")).toBe(true);
    expect(node.hasAttribute("inert")).toBe(true);
    expect(node.getAttribute("aria-hidden")).toBe("true");

    await settle(COLLAPSIBLE_RAIL_MS + 60);
    expect(rail()).toBeNull();
  });

  it("宽度的 transitionend 提前结束退场;透明度的 transitionend 不算", async () => {
    view = await mount(ui(true));
    await view.rerender(ui(false));
    const node = requireRail();
    await dispatchTransitionEnd(node, "opacity");
    expect(rail()).not.toBeNull();
    await dispatchTransitionEnd(node, "width");
    expect(rail()).toBeNull();
  });

  it("退场途中再展开:节点不卸载,回到展开态", async () => {
    view = await mount(ui(true));
    await view.rerender(ui(false));
    await settle(40);
    await view.rerender(ui(true));
    await settle(COLLAPSIBLE_RAIL_MS + 60);
    const node = requireRail();
    expect(node.classList.contains("easy-rail-open")).toBe(true);
    expect(node.hasAttribute("inert")).toBe(false);
  });

  it("keepMounted:收起后保留子树与其状态,但 inert 不可聚焦", async () => {
    view = await mount(ui(true, { keepMounted: true }));
    const counter = document.body.querySelector<HTMLElement>("[data-test-id='counter']");
    if (!counter) throw new Error("counter missing");
    await act(async () => {
      counter.click();
    });
    expect(counter.textContent).toBe("1");

    await view.rerender(ui(false, { keepMounted: true }));
    await settle(COLLAPSIBLE_RAIL_MS + 60);
    const node = requireRail();
    expect(node.hasAttribute("inert")).toBe(true);
    expect(node.getAttribute("aria-hidden")).toBe("true");
    expect(node.contains(counter)).toBe(true);

    await view.rerender(ui(true, { keepMounted: true }));
    await settle(50);
    expect(requireRail().classList.contains("easy-rail-open")).toBe(true);
    expect(counter.isConnected).toBe(true);
    expect(counter.textContent).toBe("1");
  });

  it("减少动态效果:展开不等下一帧,收起立即卸载", async () => {
    installReducedMotion();
    view = await mount(ui(false));
    await view.rerender(ui(true));
    const node = requireRail();
    expect(node.classList.contains("easy-rail-open")).toBe(true);
    expect(node.hasAttribute("inert")).toBe(false);

    await view.rerender(ui(false));
    expect(rail()).toBeNull();
  });

  it("motion=\"none\":与减少动态同样同步切换,节点写 data-easy-motion=none 关掉 CSS 过渡", async () => {
    view = await mount(ui(false, { motion: "none" }));
    await view.rerender(ui(true, { motion: "none" }));
    const node = requireRail();
    expect(node.classList.contains("easy-rail-open")).toBe(true);
    expect(node.getAttribute("data-easy-motion")).toBe("none");
    await view.rerender(ui(false, { motion: "none" }));
    expect(rail()).toBeNull();
  });
});
