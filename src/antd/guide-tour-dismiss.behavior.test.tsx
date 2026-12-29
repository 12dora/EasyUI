// @vitest-environment happy-dom
/**
 * GuideTour 何时自己结束。
 * 用户风险:引导指着行尾 ⋯,用户照做打开了侧滑,引导的灰罩与聚光孔还钉在表格上 —— 看起来侧滑下面多出一个「焦点窗」。
 */
import { Modal } from "antd";
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { ActionMenu } from "../primitives/action-menu";
import { Dialog } from "../primitives/dialog";
import { SlideOver } from "../primitives/slide-over";
import { GuideTour, isCoveredByModal, topmostModal } from "./guide-tour";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  window.localStorage.clear();
});

/** happy-dom 不排版:给目标一个非零矩形,resolveTourTarget 才认它。 */
function giveRect(testId: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-test-id="${testId}"]`)!;
  el.getBoundingClientRect = () => ({ x: 0, y: 0, width: 40, height: 20, top: 0, left: 0, right: 40, bottom: 20, toJSON: () => ({}) });
  return el;
}

async function dispatch(target: Element, event: Event): Promise<void> {
  await act(async () => {
    target.dispatchEvent(event);
  });
}

function tourShown(): boolean {
  return document.querySelector('[data-test-id="tour-step-0"]') !== null;
}

interface PageProps {
  onTourChange: (open: boolean) => void;
  layer?: "slide-over" | "dialog" | "antd-modal";
}

/** 页面:引导指着 `target`;`opener` 打开一个模态层。 */
function Page({ onTourChange, layer = "slide-over" }: PageProps) {
  const [tour, setTour] = useState(true);
  const [modal, setModal] = useState(false);
  return (
    <MotionPolicy level="none">
      <button data-test-id="target">目标</button>
      <button data-test-id="other">别处</button>
      <button data-test-id="opener" onClick={() => setModal(true)}>
        打开
      </button>
      <GuideTour
        testId="tour"
        storageKey="tour-seen"
        open={tour}
        onOpenChange={(next) => {
          setTour(next);
          onTourChange(next);
        }}
        steps={[{ target: "target", title: "在这里处理", description: "点这里" }]}
      />
      {layer === "slide-over" ? (
        <SlideOver open={modal} onClose={() => setModal(false)} title="录入" testId="sheet">
          内容
        </SlideOver>
      ) : null}
      {layer === "dialog" ? (
        <Dialog open={modal} onClose={() => setModal(false)} title="确认" testId="dlg">
          内容
        </Dialog>
      ) : null}
      {layer === "antd-modal" ? (
        <Modal open={modal} onCancel={() => setModal(false)} title="antd" transitionName="" maskTransitionName="">
          内容
        </Modal>
      ) : null}
    </MotionPolicy>
  );
}

describe("GuideTour 激活目标即结束", () => {
  it("目标上 click:走关闭路径(onOpenChange(false) + 记为已看过),只关一次", async () => {
    const onTourChange = vi.fn();
    view = await mount(<Page onTourChange={onTourChange} />);
    await settle(30);
    const target = giveRect("target");
    expect(tourShown()).toBe(true);
    await click(target);
    await click(target);
    await settle(30);
    expect(onTourChange.mock.calls).toEqual([[false]]);
    expect(window.localStorage.getItem("tour-seen")).toBe("1");
    expect(tourShown()).toBe(false);
  });

  it("只按下指针(触屏起手滚动 / 按下后拖走)、在目标上按键、点别处:引导照旧", async () => {
    const onTourChange = vi.fn();
    view = await mount(<Page onTourChange={onTourChange} />);
    await settle(30);
    const target = giveRect("target");
    await dispatch(target, new PointerEvent("pointerdown", { bubbles: true }));
    await dispatch(target, new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    await dispatch(target, new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await click(byTestId(view.host, "other"));
    await settle(30);
    expect(onTourChange).not.toHaveBeenCalled();
    expect(tourShown()).toBe(true);
  });
});

describe("GuideTour 遇到模态层打开即结束", () => {
  it.each(["slide-over", "dialog", "antd-modal"] as const)("%s 打开时引导结束", async (layer) => {
    const onTourChange = vi.fn();
    view = await mount(<Page onTourChange={onTourChange} layer={layer} />);
    await settle(30);
    giveRect("target");
    await click(byTestId(view.host, "opener"));
    await settle(50);
    expect(document.querySelector('[aria-modal="true"]')).not.toBeNull();
    expect(onTourChange).toHaveBeenCalledWith(false);
    expect(tourShown()).toBe(false);
  });

  it("打开时已有模态层、目标在它外面(深链侧滑 + 落地引导):引导立即结束,不在侧滑上画灰罩", async () => {
    const onOpenChange = vi.fn();
    view = await mount(
      <MotionPolicy level="none">
        <button data-test-id="page-target">页面上的目标</button>
        <SlideOver open onClose={() => undefined} title="深链" testId="sheet">
          内容
        </SlideOver>
      </MotionPolicy>,
    );
    giveRect("page-target");
    await view.rerender(
      <MotionPolicy level="none">
        <button data-test-id="page-target">页面上的目标</button>
        <SlideOver open onClose={() => undefined} title="深链" testId="sheet">
          内容
        </SlideOver>
        <GuideTour testId="tour" open onOpenChange={onOpenChange} steps={[{ target: "page-target", title: "这里" }]} />
      </MotionPolicy>,
    );
    await settle(30);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("目标就在已开的模态层里:引导照常", async () => {
    const onOpenChange = vi.fn();
    view = await mount(
      <MotionPolicy level="none">
        <SlideOver open onClose={() => undefined} title="侧滑" testId="sheet">
          <button data-test-id="in-sheet">侧滑里的目标</button>
        </SlideOver>
      </MotionPolicy>,
    );
    giveRect("in-sheet");
    await view.rerender(
      <MotionPolicy level="none">
        <SlideOver open onClose={() => undefined} title="侧滑" testId="sheet">
          <button data-test-id="in-sheet">侧滑里的目标</button>
        </SlideOver>
        <GuideTour testId="tour" open onOpenChange={onOpenChange} steps={[{ target: "in-sheet", title: "这里" }]} />
      </MotionPolicy>,
    );
    await settle(30);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(tourShown()).toBe(true);
  });

  // 从侧滑里再开一层:两个 portal 是兄弟节点,目标不可能同时在两层里。
  it.each([
    ["in-top", true],
    ["in-below", false],
  ])("叠着两层模态时只看最上层:目标 %s,引导照常 = %s", async (target, stays) => {
    const onOpenChange = vi.fn();
    const layers = (
      <>
        <SlideOver open onClose={() => undefined} title="下层" testId="below">
          <button data-test-id="in-below">下层里的目标</button>
        </SlideOver>
        <SlideOver open onClose={() => undefined} title="上层" testId="top">
          <button data-test-id="in-top">上层里的目标</button>
        </SlideOver>
      </>
    );
    view = await mount(
      <MotionPolicy level="none">
        {layers}
        {null}
      </MotionPolicy>,
    );
    giveRect(target);
    expect(isCoveredByModal(byTestId(document.body, target))).toBe(!stays);
    expect(topmostModal()?.contains(byTestId(document.body, "in-top"))).toBe(true);
    await view.rerender(
      <MotionPolicy level="none">
        {layers}
        <GuideTour testId="tour" open onOpenChange={onOpenChange} steps={[{ target, title: "这里" }]} />
      </MotionPolicy>,
    );
    await settle(30);
    expect(onOpenChange).toHaveBeenCalledTimes(stays ? 0 : 1);
  });

  it("引导打开时已经开着的模态层不算", async () => {
    const onOpenChange = vi.fn();
    view = await mount(
      <Dialog open onClose={() => undefined} title="详情" testId="dlg">
        <GuideTour open onOpenChange={onOpenChange} steps={[{ title: "第一步" }]} />
      </Dialog>,
    );
    await settle(50);
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("引导指着 ⋯,选项打开侧滑", () => {
  function RowPage() {
    const [tour, setTour] = useState(true);
    const [sheet, setSheet] = useState(false);
    return (
      <MotionPolicy level="none">
        <span data-test-id="row-actions-wrap">
          <ActionMenu testId="row" items={[{ key: "receipt", label: "录入客户收货", onSelect: () => setSheet(true) }]} />
        </span>
        <GuideTour testId="tour" open={tour} onOpenChange={setTour} steps={[{ target: "row-actions-wrap", title: "核对收货数量" }]} />
        <SlideOver open={sheet} onClose={() => setSheet(false)} title="录入客户收货" testId="sheet">
          内容
        </SlideOver>
      </MotionPolicy>
    );
  }

  it("点 ⋯ 引导即结束;选项打开侧滑后焦点进侧滑,侧滑关闭后焦点回 ⋯", async () => {
    view = await mount(<RowPage />);
    await settle(30);
    giveRect("row-actions-wrap");
    const trigger = byTestId(view.host, "row");
    await dispatch(trigger, new PointerEvent("pointerdown", { bubbles: true }));
    await click(trigger);
    await settle(30);
    expect(tourShown()).toBe(false);
    const item = byTestId(document.body, "row-item-receipt");
    await dispatch(item, new PointerEvent("pointerdown", { bubbles: true }));
    await click(item);
    await settle(30);
    expect(byTestId(document.body, "sheet-panel").contains(document.activeElement)).toBe(true);
    await click(byTestId(document.body, "sheet-close"));
    await settle(30);
    expect(document.activeElement).toBe(trigger);
  });
});
