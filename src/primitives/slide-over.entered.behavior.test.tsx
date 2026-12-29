// @vitest-environment happy-dom
/**
 * 用户风险:侧滑里的重正文(权限矩阵、大表格)和入场动画挤在同一帧,面板「顿一下」才滑出来;宿主为了避开只能嗅探
 * `.easy-drawer-panel-enter*` 类名与关键帧名,库一改名就静默失效。退场时正文又塌回骨架,关闭也闪。
 * 核对:`onEntered` / `useSlideOverEntered()` / `deferBody` 只认面板自己的入场关键帧或兜底计时;无动效立即;退场保留正文;
 * 测试开关 `setSlideOverDeferral(false)` 让宿主用例保持同步。
 */
import { act, StrictMode, useRef, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { resetSlideOverDeferral, setSlideOverDeferral } from "../testing";
import { SlideOver, useSlideOverEntered } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ENTER_MS = Math.round(DURATION.base * 1000);
const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  resetSlideOverDeferral();
  if (originalMatchMedia) Object.defineProperty(window, "matchMedia", originalMatchMedia);
  else delete (window as unknown as { matchMedia?: unknown }).matchMedia;
});

function query(testId: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
}

function requireNode(testId: string): HTMLElement {
  const node = query(testId);
  if (!node) throw new Error(`missing ${testId}`);
  return node;
}

async function animationEnd(target: Element, animationName: string) {
  const event = new Event("animationend", { bubbles: true });
  Object.defineProperty(event, "animationName", { value: animationName });
  await act(async () => {
    target.dispatchEvent(event);
  });
}

function Heavy() {
  return <p data-test-id="heavy">权限矩阵</p>;
}

/** 正文里读入场信号的探针。 */
function Probe() {
  const entered = useSlideOverEntered();
  return <span data-test-id="probe" data-entered={entered ? "true" : "false"} />;
}

interface SheetOptions {
  side?: "left" | "right";
  onEntered?: () => void;
  deferBody?: boolean | { minHeight?: number | string };
  title?: string;
  children?: ReactNode;
}

function sheet(open: boolean, options: SheetOptions = {}) {
  return (
    <SlideOver open={open} onClose={() => undefined} side={options.side} label="详情" title={options.title} onEntered={options.onEntered} deferBody={options.deferBody} testId="sheet">
      {options.children ?? (
        <>
          <Probe />
          <Heavy />
        </>
      )}
    </SlideOver>
  );
}

const entered = () => requireNode("probe").getAttribute("data-entered");

describe("SlideOver 入场结束信号", () => {
  it("面板自己的入场 animationend 才算:子元素冒泡、别的关键帧都不算;onEntered 每次打开只调一次", async () => {
    const onEntered = vi.fn();
    view = await mount(sheet(true, { onEntered }));
    expect(entered()).toBe("false");
    await animationEnd(requireNode("probe"), "easyDrawerPanelInRight");
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelIn");
    expect(entered()).toBe("false");
    expect(onEntered).not.toHaveBeenCalled();
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(entered()).toBe("true");
    expect(onEntered).toHaveBeenCalledTimes(1);
    // 重渲染(内联回调换引用)不重复触发。
    await view.rerender(sheet(true, { onEntered: () => onEntered() }));
    expect(onEntered).toHaveBeenCalledTimes(1);
  });

  it("左侧只认左侧入场关键帧", async () => {
    view = await mount(sheet(true, { side: "left" }));
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(entered()).toBe("false");
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelIn");
    expect(entered()).toBe("true");
  });

  it("animationend 没来时按动效时长兜底", async () => {
    const onEntered = vi.fn();
    view = await mount(sheet(true, { onEntered }));
    await settle(Math.max(0, ENTER_MS - 80));
    expect(entered()).toBe("false");
    await settle(160);
    expect(entered()).toBe("true");
    expect(onEntered).toHaveBeenCalledTimes(1);
  });

  it("关闭后再打开重新等入场,onEntered 再调一次", async () => {
    const onEntered = vi.fn();
    view = await mount(sheet(true, { onEntered }));
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    await view.rerender(sheet(false, { onEntered }));
    expect(entered()).toBe("true");
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelOutRight");
    expect(query("sheet")).toBeNull();
    await view.rerender(sheet(true, { onEntered }));
    expect(entered()).toBe("false");
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(onEntered).toHaveBeenCalledTimes(2);
  });

  it("兜底时长取 max(动效 token, 面板计算出的 animation-duration) + 50ms", async () => {
    const original = window.getComputedStyle;
    const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((element: Element, pseudo?: string | null) => {
      const style = original.call(window, element, pseudo);
      if ((element as HTMLElement).dataset.testId !== "sheet-panel") return style;
      return new Proxy(style, { get: (target, key) => (key === "animationDuration" ? "0.1s, 600ms" : Reflect.get(target, key)) });
    });
    view = await mount(sheet(true));
    await settle(600);
    expect(entered()).toBe("false");
    await settle(100);
    expect(entered()).toBe("true");
    spy.mockRestore();
  });

  it("退场途中重新打开:正文是同一个节点(不换回骨架、状态不丢),useSlideOverEntered 保持 true", async () => {
    view = await mount(sheet(true, { deferBody: true }));
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    const heavy = requireNode("heavy");
    await view.rerender(sheet(false, { deferBody: true }));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("closing");
    await view.rerender(sheet(true, { deferBody: true }));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("open");
    expect(requireNode("heavy")).toBe(heavy);
    expect(query("sheet-body-skeleton")).toBeNull();
    expect(entered()).toBe("true");
  });

  it("StrictMode 下 onEntered 每次打开也只调一次", async () => {
    const onEntered = vi.fn();
    view = await mount(<StrictMode>{sheet(true, { onEntered })}</StrictMode>);
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(onEntered).toHaveBeenCalledTimes(1);
    await view.rerender(<StrictMode>{sheet(true, { onEntered })}</StrictMode>);
    expect(onEntered).toHaveBeenCalledTimes(1);
  });

  it("MotionPolicy none / 系统减少动态:打开即入场结束", async () => {
    const onEntered = vi.fn();
    view = await mount(<MotionPolicy level="none" mirrorToDocument={false}>{sheet(true, { onEntered, deferBody: true })}</MotionPolicy>);
    expect(entered()).toBe("true");
    expect(query("heavy")).not.toBeNull();
    expect(onEntered).toHaveBeenCalledTimes(1);
    await view.unmount();
    installReducedMotion(true);
    view = await mount(sheet(true, { deferBody: true }));
    expect(entered()).toBe("true");
    expect(query("sheet-body-skeleton")).toBeNull();
  });

  it("不在 SlideOver 里调用时恒为 true", async () => {
    view = await mount(<Probe />);
    expect(view.host.querySelector("[data-test-id='probe']")?.getAttribute("data-entered")).toBe("true");
  });
});

describe("SlideOver deferBody", () => {
  it("入场期间只有固定最小高度的骨架(读屏 status),入场后挂正文;标题栏不延后", async () => {
    view = await mount(sheet(true, { deferBody: { minHeight: 320 }, title: "授权详情" }));
    expect(query("heavy")).toBeNull();
    const skeleton = requireNode("sheet-body-skeleton");
    expect(skeleton.style.minHeight).toBe("320px");
    expect(skeleton.getAttribute("role")).toBe("status");
    expect(skeleton.getAttribute("aria-busy")).toBe("true");
    expect(skeleton.getAttribute("aria-label")).toBe("加载中");
    expect(requireNode("sheet-title").textContent).toBe("授权详情");
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(query("heavy")).not.toBeNull();
    expect(query("sheet-body-skeleton")).toBeNull();
  });

  it("true 用缺省高度;退场期间保留正文,不塌回骨架", async () => {
    view = await mount(sheet(true, { deferBody: true }));
    expect(requireNode("sheet-body-skeleton").style.minHeight).toBe("16rem");
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    const heavy = requireNode("heavy");
    await view.rerender(sheet(false, { deferBody: true }));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("closing");
    expect(requireNode("heavy")).toBe(heavy);
    expect(query("sheet-body-skeleton")).toBeNull();
  });

  it("initialFocusRef 指向延后正文里的控件:正文挂上时焦点从面板移到它;用户已移走焦点则不抢", async () => {
    function FocusSheet({ open }: { open: boolean }) {
      const target = useRef<HTMLInputElement>(null);
      return (
        <SlideOver open={open} onClose={() => undefined} label="编辑" deferBody initialFocusRef={target} testId="sheet">
          <button type="button" data-test-id="first">其它</button>
          <input ref={target} data-test-id="target" />
        </SlideOver>
      );
    }
    view = await mount(<FocusSheet open />);
    expect(document.activeElement).toBe(requireNode("sheet-panel"));
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(document.activeElement).toBe(requireNode("target"));
    await view.unmount();
    view = await mount(<FocusSheet open />);
    const outside = document.createElement("button");
    requireNode("sheet-panel").appendChild(outside);
    outside.focus();
    await animationEnd(requireNode("sheet-panel"), "easyDrawerPanelInRight");
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it("不给 deferBody:正文与打开同帧挂载(老用法不变)", async () => {
    view = await mount(sheet(true));
    expect(query("heavy")).not.toBeNull();
    expect(query("sheet-body-skeleton")).toBeNull();
  });

  it("测试开关 setSlideOverDeferral(false):打开即挂正文、onEntered 立即调用", async () => {
    setSlideOverDeferral(false);
    const onEntered = vi.fn();
    view = await mount(sheet(true, { deferBody: true, onEntered }));
    expect(query("heavy")).not.toBeNull();
    expect(entered()).toBe("true");
    expect(onEntered).toHaveBeenCalledTimes(1);
  });
});
