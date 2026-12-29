// @vitest-environment happy-dom
/**
 * 用户风险:触屏向右滑动悬浮条收起时吞掉按钮点击或键盘激活、抢掉纵向滚动或双指缩放、
 * 拖动 Portal 弹层误收起、用过期位移误判收起,或鼠标 / 触控笔误触发拖动。
 * 这里同时验证 FloatingBar 与 RecordNavigator 共用的触屏滑动停靠。
 */
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { Button } from "./button";
import { EDGE_DOCK_SWIPE_THRESHOLD_PX } from "./edge-dock";
import { FloatingBar } from "./floating-bar";
import { RecordNavigator } from "./record-navigator";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  window.localStorage.clear();
  installReducedMotion(false);
});

interface PointerInit {
  clientX: number;
  clientY?: number;
  pointerId?: number;
  pointerType?: string;
  isPrimary?: boolean;
}

function buildPointerEvent(type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel", init: PointerInit): Event {
  const details = {
    pointerId: init.pointerId ?? 1,
    pointerType: init.pointerType ?? "touch",
    isPrimary: init.isPrimary ?? true,
  };
  const base = { bubbles: true, cancelable: true, clientX: init.clientX, clientY: init.clientY ?? 20, button: 0 };
  if (typeof PointerEvent === "function") return new PointerEvent(type, { ...base, ...details });
  const event = new MouseEvent(type, base);
  Object.defineProperties(event, {
    pointerId: { value: details.pointerId },
    pointerType: { value: details.pointerType },
    isPrimary: { value: details.isPrimary },
  });
  return event;
}

async function pointer(target: Element, type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel", init: PointerInit) {
  await act(async () => {
    target.dispatchEvent(buildPointerEvent(type, init));
  });
}

describe("触屏水平右滑收起(FloatingBar 与 RecordNavigator 共用)", () => {
  it("触屏向右拖过阈值即收起并交接焦点;低于阈值松手弹回;鼠标与触控笔不触发拖动", async () => {
    view = await mount(
      <FloatingBar testId="bar">
        <span data-test-id="text">正在以示例身份查看</span>
      </FloatingBar>,
    );
    const surface = byTestId(document.body, "bar").querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    expect(surface.className).toContain("[touch-action:pan-y_pinch-zoom]");

    // 鼠标与触控笔一律不启动滑动(改点收起按钮)。
    for (const pointerType of ["mouse", "pen"]) {
      await pointer(surface, "pointerdown", { clientX: 100, pointerType });
      await pointer(surface, "pointermove", { clientX: 200, pointerType });
      expect(surface.style.transform).toBe("");
      await pointer(surface, "pointerup", { clientX: 200, pointerType });
      expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");
    }

    // 触屏低于阈值:拖动中有位移,松手弹回不收起。
    await pointer(surface, "pointerdown", { clientX: 100, pointerType: "touch" });
    await pointer(surface, "pointermove", { clientX: 100 + EDGE_DOCK_SWIPE_THRESHOLD_PX - 12, pointerType: "touch" });
    expect(surface.style.transform).toContain("translateX(");
    await pointer(surface, "pointerup", { clientX: 100 + EDGE_DOCK_SWIPE_THRESHOLD_PX - 12, pointerType: "touch" });
    expect(surface.style.transform).toBe("");
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");

    // 触屏超过阈值:收起并把焦点交给停靠标签。
    await pointer(surface, "pointerdown", { clientX: 100, pointerType: "touch", pointerId: 2 });
    await pointer(surface, "pointermove", { clientX: 100 + EDGE_DOCK_SWIPE_THRESHOLD_PX + 10, pointerType: "touch", pointerId: 2 });
    await pointer(surface, "pointerup", { clientX: 100 + EDGE_DOCK_SWIPE_THRESHOLD_PX + 10, pointerType: "touch", pointerId: 2 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("true");
    expect(document.activeElement).toBe(byTestId(document.body, "bar-dock"));
  });

  it("松手按释放点实时位移判定(非最后一次 move 位移)", async () => {
    view = await mount(<FloatingBar testId="bar"><span>提示</span></FloatingBar>);
    const surface = byTestId(document.body, "bar").querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    // move 超过阈值(55px),但释放点拉回阈值内(40px):不收起。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 1 });
    await pointer(surface, "pointermove", { clientX: 155, pointerId: 1 });
    await pointer(surface, "pointerup", { clientX: 140, pointerId: 1 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");

    // move 已锁定但在阈值内(40px),释放点跨过阈值(55px):收起。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 2 });
    await pointer(surface, "pointermove", { clientX: 140, pointerId: 2 });
    await pointer(surface, "pointerup", { clientX: 155, pointerId: 2 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("true");
  });

  it("第二根手指按下或 pointercancel 取消当前手势,让给双指缩放", async () => {
    view = await mount(<FloatingBar testId="bar"><span>提示</span></FloatingBar>);
    const surface = byTestId(document.body, "bar").querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 1 });
    await pointer(surface, "pointermove", { clientX: 170, pointerId: 1 });
    expect(surface.style.transform).toBe("translateX(70px)");
    // 第二根手指按下:立即取消。
    await pointer(surface, "pointerdown", { clientX: 150, pointerId: 2, isPrimary: false });
    expect(surface.style.transform).toBe("");
    await pointer(surface, "pointerup", { clientX: 170, pointerId: 1 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");

    // pointercancel 取消。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 3 });
    await pointer(surface, "pointermove", { clientX: 170, pointerId: 3 });
    await pointer(surface, "pointercancel", { clientX: 170, pointerId: 3 });
    expect(surface.style.transform).toBe("");
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");
  });
});

describe("触屏右滑边界保护与 RecordNavigator 共用", () => {
  it("仅吞掉本次手势的合成 click:新 pointerdown 或键盘激活按钮都不被吞掉", async () => {
    const onAction = vi.fn();
    view = await mount(
      <FloatingBar testId="bar">
        <span>提示</span>
        <Button size="sm" onClick={onAction} testId="bar-act">退出</Button>
      </FloatingBar>,
    );
    const surface = byTestId(document.body, "bar").querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    const btn = byTestId(document.body, "bar-act");

    // 完成一次未达阈值的触屏拖动:紧随其后的合成 click 被吞掉。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 1 });
    await pointer(surface, "pointermove", { clientX: 130, pointerId: 1 });
    // 浏览器在同一轮事件里派发抬手与合成 click;中间让出事件循环,抑制就按设计过期了。
    await act(async () => {
      surface.dispatchEvent(buildPointerEvent("pointerup", { clientX: 130, pointerId: 1 }));
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
    expect(onAction).not.toHaveBeenCalled();

    // 再次完成触屏拖动但没有合成 click,接着正常点按按钮(pointerdown -> click):不被吞掉。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 2 });
    await pointer(surface, "pointermove", { clientX: 130, pointerId: 2 });
    await pointer(surface, "pointerup", { clientX: 130, pointerId: 2 });
    await pointer(btn, "pointerdown", { clientX: 120, pointerType: "touch", pointerId: 3 });
    await pointer(btn, "pointerup", { clientX: 120, pointerType: "touch", pointerId: 3 });
    await click(btn);
    expect(onAction).toHaveBeenCalledTimes(1);

    // 拖动后无合成 click,随后键盘激活按钮(或经过一个事件循环):不被吞掉。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 4 });
    await pointer(surface, "pointermove", { clientX: 130, pointerId: 4 });
    await pointer(surface, "pointerup", { clientX: 130, pointerId: 4 });
    await act(async () => {
      btn.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    await click(btn);
    expect(onAction).toHaveBeenCalledTimes(2);

    // 拖动后无合成 click 且无 keydown / pointerdown,宏任务结束后抑制自动过期。
    await pointer(surface, "pointerdown", { clientX: 100, pointerId: 5 });
    await pointer(surface, "pointermove", { clientX: 130, pointerId: 5 });
    await pointer(surface, "pointerup", { clientX: 130, pointerId: 5 });
    await settle(1);
    await click(btn);
    expect(onAction).toHaveBeenCalledTimes(3);
  });

  it("忽略 currentTarget 之外(Portal 弹层)、纵向滚动、左滑与交互控件起点", async () => {
    const onAction = vi.fn();
    function WithPortalMenu() {
      return (
        <FloatingBar testId="bar">
          <span>正在查看</span>
          <Button size="sm" onClick={onAction} testId="bar-act">退出</Button>
          {createPortal(
            <div data-test-id="portal-menu">
              <button type="button" data-test-id="portal-item">菜单项</button>
            </div>,
            document.body,
          )}
        </FloatingBar>
      );
    }
    view = await mount(<WithPortalMenu />);
    const surface = byTestId(document.body, "bar").querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;

    // 拖动 Portal 弹层里的按钮(React 指针事件会冒泡到 surface,但 DOM 不在 surface 内):不收起。
    const portalItem = byTestId(document.body, "portal-item");
    await pointer(portalItem, "pointerdown", { clientX: 100, pointerId: 1 });
    await pointer(portalItem, "pointermove", { clientX: 200, pointerId: 1 });
    await pointer(portalItem, "pointerup", { clientX: 200, pointerId: 1 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");

    // 纵向滑动优先让给滚动。
    await pointer(surface, "pointerdown", { clientX: 100, clientY: 100, pointerId: 2 });
    await pointer(surface, "pointermove", { clientX: 112, clientY: 160, pointerId: 2 });
    await pointer(surface, "pointerup", { clientX: 180, clientY: 160, pointerId: 2 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");

    // 向左滑不收起。
    await pointer(surface, "pointerdown", { clientX: 200, pointerId: 3 });
    await pointer(surface, "pointermove", { clientX: 120, pointerId: 3 });
    await pointer(surface, "pointerup", { clientX: 120, pointerId: 3 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");

    // 从条内按钮起点滑不收起,点击照常生效。
    const btn = byTestId(document.body, "bar-act");
    await pointer(btn, "pointerdown", { clientX: 100, pointerId: 4 });
    await pointer(btn, "pointermove", { clientX: 200, pointerId: 4 });
    await pointer(btn, "pointerup", { clientX: 200, pointerId: 4 });
    await click(btn);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("false");
  });

  it("减少动态 / MotionPolicy none 下拖动不写位移样式,拖过阈值松手仍直接收起", async () => {
    installReducedMotion(true);
    view = await mount(
      <MotionPolicy level="none" wrapper={false} mirrorToDocument={false}>
        <FloatingBar testId="bar"><span>提示</span></FloatingBar>
      </MotionPolicy>,
    );
    const surface = byTestId(document.body, "bar").querySelector<HTMLElement>("[data-part='floating-bar-surface']")!;
    await pointer(surface, "pointerdown", { clientX: 100 });
    await pointer(surface, "pointermove", { clientX: 180 });
    expect(surface.style.transform).toBe("");
    await pointer(surface, "pointerup", { clientX: 180 });
    expect(byTestId(document.body, "bar").getAttribute("data-collapsed")).toBe("true");
  });

  it("RecordNavigator 共用同一套触屏滑动停靠:向右拖过阈值即收起,点上一条 / 下一条不受影响", async () => {
    const onNext = vi.fn();
    view = await mount(
      <RecordNavigator counter="1 / 12" caption="示例合同" onPrev={() => undefined} onNext={onNext} testId="nav" />,
    );
    await click(byTestId(document.body, "nav-next"));
    expect(onNext).toHaveBeenCalledTimes(1);
    const surface = byTestId(document.body, "nav").querySelector<HTMLElement>("[data-part='record-navigator-surface']")!;
    expect(surface.className).toContain("[touch-action:pan-y_pinch-zoom]");
    await pointer(surface, "pointerdown", { clientX: 100, pointerType: "touch" });
    await pointer(surface, "pointermove", { clientX: 100 + EDGE_DOCK_SWIPE_THRESHOLD_PX + 12, pointerType: "touch" });
    await pointer(surface, "pointerup", { clientX: 100 + EDGE_DOCK_SWIPE_THRESHOLD_PX + 12, pointerType: "touch" });
    expect(byTestId(document.body, "nav").getAttribute("data-collapsed")).toBe("true");
    expect(document.activeElement).toBe(byTestId(document.body, "nav-dock"));
  });
});
