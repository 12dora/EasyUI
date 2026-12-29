// @vitest-environment happy-dom
/**
 * 用户风险:滑出面板是模态的。关得太早(没有退场)会闪;退场时还能点能 Tab,用户会点到正在离开的面板;
 * 焦点不回触发按钮,键盘用户关完面板就迷路;面板里再弹一个对话框时一次 Esc 连关两层,草稿就丢了。
 * 减少动态效果时动画被 CSS 关掉、animationend 永远不来,面板必须立即卸载,不能留一个看不见的模态层。
 */
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { DURATION } from "../motion";
import { MotionPolicy } from "../motion-policy";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";

/** 默认档退场兜底时长:与 useOverlayMotion().exitMs(DURATION.base) 同式(round(秒 × 1000))。 */
const EXIT_MS = Math.round(DURATION.base * 1000);

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const originalMatchMedia = Object.getOwnPropertyDescriptor(window, "matchMedia");
let view: MountedView | null = null;
let trigger: HTMLButtonElement | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  trigger?.remove();
  trigger = null;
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

interface SheetOptions {
  side?: "left" | "right";
  onClose?: () => void;
  nestedDialog?: boolean;
  onDialogClose?: () => void;
}

function sheet(open: boolean, options: SheetOptions = {}) {
  return (
    <SlideOver
      open={open}
      onClose={options.onClose ?? (() => undefined)}
      side={options.side}
      label="目录与笔记"
      labels={{ close: "收起目录与笔记" }}
      testId="sheet"
    >
      <button type="button" data-test-id="inside">
        内部按钮
      </button>
      <Dialog open={options.nestedDialog ?? false} onClose={options.onDialogClose ?? (() => undefined)} title="嵌套" labels={{ close: "关闭" }}>
        <p>嵌套对话框</p>
      </Dialog>
    </SlideOver>
  );
}

async function animationEnd(target: Element, animationName: string) {
  const event = new Event("animationend", { bubbles: true });
  Object.defineProperty(event, "animationName", { value: animationName });
  await act(async () => {
    target.dispatchEvent(event);
  });
}

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

describe("SlideOver", () => {
  it("右侧打开:传送到 body,模态 dialog,右侧进场 class,焦点移进面板", async () => {
    view = await mount(sheet(true));
    const root = requireNode("sheet");
    expect(view.host.contains(root)).toBe(false);
    expect(root.getAttribute("role")).toBe("dialog");
    expect(root.getAttribute("aria-modal")).toBe("true");
    expect(root.getAttribute("aria-label")).toBe("目录与笔记");
    expect(root.getAttribute("data-state")).toBe("open");
    const panel = requireNode("sheet-panel");
    expect(panel.classList.contains("easy-drawer-panel-enter-right")).toBe(true);
    expect(panel.classList.contains("right-0")).toBe(true);
    expect(panel.classList.contains("w-[min(24rem,100vw)]")).toBe(true);
    expect(panel.classList.contains("shadow-overlay")).toBe(true);
    expect(panel.classList.contains("shadow-lg")).toBe(false);
    expect(requireNode("sheet-backdrop").classList.contains("easy-drawer-backdrop-enter")).toBe(true);
    expect(document.activeElement).toBe(panel);
  });

  it("左侧沿用抽屉的左进左出 class", async () => {
    view = await mount(sheet(true, { side: "left" }));
    const panel = requireNode("sheet-panel");
    expect(panel.classList.contains("easy-drawer-panel-enter")).toBe(true);
    expect(panel.classList.contains("left-0")).toBe(true);
    await view.rerender(sheet(false, { side: "left" }));
    expect(requireNode("sheet-panel").classList.contains("easy-drawer-panel-exit")).toBe(true);
  });

  it("关闭:先停在 closing(整层 pointer-events-none、面板 inert),面板自己的退场 animationend 后才卸载", async () => {
    view = await mount(sheet(true));
    await view.rerender(sheet(false));
    const root = requireNode("sheet");
    expect(root.getAttribute("data-state")).toBe("closing");
    expect(root.hasAttribute("inert")).toBe(false);
    expect(root.classList.contains("pointer-events-none")).toBe(true);
    const panel = requireNode("sheet-panel");
    const backdrop = requireNode("sheet-backdrop");
    expect(panel.hasAttribute("inert")).toBe(true);
    expect(backdrop.hasAttribute("inert")).toBe(false);
    expect(backdrop.closest("[inert]")).toBeNull();
    expect(panel.classList.contains("easy-drawer-panel-exit-right")).toBe(true);
    expect(backdrop.classList.contains("easy-drawer-backdrop-exit")).toBe(true);

    await animationEnd(backdrop, "easyDrawerBackdropOut");
    expect(query("sheet")).not.toBeNull();
    await animationEnd(panel, "easyDrawerPanelOutRight");
    expect(query("sheet")).toBeNull();
  });

  it("入场动画迟到的 animationend、子元素的动画都不会提前结束退场", async () => {
    view = await mount(sheet(true));
    await view.rerender(sheet(false));
    const panel = requireNode("sheet-panel");
    await animationEnd(panel, "easyDrawerPanelInRight");
    expect(query("sheet")).not.toBeNull();
    await animationEnd(requireNode("inside"), "easyDrawerPanelOutRight");
    expect(query("sheet")).not.toBeNull();
    await animationEnd(panel, "easyDrawerPanelOutRight");
    expect(query("sheet")).toBeNull();
  });

  it("左侧只认左侧的退场关键帧", async () => {
    view = await mount(sheet(true, { side: "left" }));
    await view.rerender(sheet(false, { side: "left" }));
    const panel = requireNode("sheet-panel");
    await animationEnd(panel, "easyDrawerPanelOutRight");
    expect(query("sheet")).not.toBeNull();
    await animationEnd(panel, "easyDrawerPanelOut");
    expect(query("sheet")).toBeNull();
  });

  it("背景滚动锁:打开即锁,退场期间保持,卸载后逐个长属性恢复原值(含优先级);与嵌套对话框共用计数", async () => {
    const body = document.body.style;
    body.overflowY = "hidden";
    body.setProperty("overflow-x", "auto", "important");
    view = await mount(sheet(true));
    expect(body.getPropertyValue("overflow-x")).toBe("hidden");
    expect(body.getPropertyValue("overflow-y")).toBe("hidden");
    await view.rerender(sheet(true, { nestedDialog: true }));
    await view.rerender(sheet(false, { nestedDialog: false }));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("closing");
    expect(body.getPropertyValue("overflow-x")).toBe("hidden");
    await settle(EXIT_MS + 450);
    expect(query("sheet")).toBeNull();
    expect(body.getPropertyValue("overflow-y")).toBe("hidden");
    expect(body.getPropertyPriority("overflow-y")).toBe("");
    expect(body.getPropertyValue("overflow-x")).toBe("auto");
    expect(body.getPropertyPriority("overflow-x")).toBe("important");
    body.removeProperty("overflow-x");
    body.removeProperty("overflow-y");
  });

  it("MotionPolicy none:关闭即卸载;subtle:档位写在 portal 根节点上", async () => {
    view = await mount(<MotionPolicy level="none" mirrorToDocument={false}>{sheet(true)}</MotionPolicy>);
    expect(requireNode("sheet").getAttribute("data-easy-motion")).toBe("none");
    await view.rerender(<MotionPolicy level="none" mirrorToDocument={false}>{sheet(false)}</MotionPolicy>);
    expect(query("sheet")).toBeNull();
    await view.unmount();
    view = await mount(<MotionPolicy level="subtle" mirrorToDocument={false}>{sheet(true)}</MotionPolicy>);
    expect(requireNode("sheet").getAttribute("data-easy-motion")).toBe("subtle");
  });

  it("motion={{ duration }}:时长变量写在遮罩与面板上", async () => {
    view = await mount(
      <SlideOver open onClose={() => undefined} label="x" motion={{ duration: 0.5 }} testId="sheet">
        <p>内容</p>
      </SlideOver>,
    );
    expect(requireNode("sheet-panel").style.getPropertyValue("--easy-motion-duration")).toBe("0.5s");
    expect(requireNode("sheet-backdrop").style.getPropertyValue("--easy-motion-duration")).toBe("0.5s");
  });

  it("animationend 没来时兜底计时卸载;退场途中再打开直接回到 open", async () => {
    view = await mount(sheet(true));
    await view.rerender(sheet(false));
    await view.rerender(sheet(true));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("open");
    expect(requireNode("sheet-panel").hasAttribute("inert")).toBe(false);

    await view.rerender(sheet(false));
    await settle(EXIT_MS + 110);
    expect(query("sheet")).toBeNull();
  });

});

describe("SlideOver 交互与环境", () => {
  it("Esc 与遮罩点击都调用 onClose", async () => {
    const onClose = vi.fn();
    view = await mount(sheet(true, { onClose }));
    await pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => {
      requireNode("sheet-backdrop").click();
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("面板里嵌套的对话框开着时,Esc 只关对话框,不连带关面板", async () => {
    const onClose = vi.fn();
    const onDialogClose = vi.fn();
    view = await mount(sheet(true, { onClose, onDialogClose }));
    await view.rerender(sheet(true, { onClose, onDialogClose, nestedDialog: true }));
    await settle(10);
    await pressEscape();
    expect(onDialogClose).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("开始退场时焦点就还给打开前的触发按钮", async () => {
    trigger = document.createElement("button");
    trigger.textContent = "打开";
    document.body.appendChild(trigger);
    trigger.focus();
    view = await mount(sheet(true));
    expect(document.activeElement).toBe(requireNode("sheet-panel"));
    await view.rerender(sheet(false));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("closing");
    expect(document.activeElement).toBe(trigger);
  });

  it("服务端渲染为空,hydration 不报不匹配,挂载后才出现传送门", async () => {
    const markup = renderToString(sheet(true));
    expect(markup).toBe("");
    const host = document.createElement("div");
    host.innerHTML = markup;
    document.body.appendChild(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | null = null;
    await act(async () => {
      root = hydrateRoot(host, sheet(true), { onRecoverableError: (error) => errors.push(error) });
    });
    expect(errors).toEqual([]);
    expect(requireNode("sheet").getAttribute("data-state")).toBe("open");
    await act(async () => {
      root?.unmount();
    });
    host.remove();
  });

  it("减少动态效果:关闭立即卸载,不留看不见的模态层", async () => {
    installReducedMotion();
    view = await mount(sheet(true));
    expect(requireNode("sheet").getAttribute("data-state")).toBe("open");
    await view.rerender(sheet(false));
    expect(query("sheet")).toBeNull();
  });
});
