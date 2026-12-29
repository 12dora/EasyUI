// @vitest-environment happy-dom
/**
 * ActionMenu 关闭后的焦点去向。
 * 用户风险:选项打开侧滑 / 对话框 / antd Modal 后,新层关掉时焦点丢在 body 上,键盘用户找不到刚才的行;
 * 指针点选后还焦点却在 ⋯ 上画出键盘焦点环。
 */
import { Modal } from "antd";
import { act, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { ActionMenu } from "./action-menu";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

async function dispatch(target: Element, event: Event): Promise<void> {
  await act(async () => {
    target.dispatchEvent(event);
  });
}

/** 指针点选:pointerdown + click,与真实点击的事件序一致。 */
async function pointerSelect(target: Element): Promise<void> {
  await dispatch(target, new PointerEvent("pointerdown", { bubbles: true }));
  await click(target);
}

function Row({ layer }: { layer: "sheet" | "dialog" | "antd" }) {
  const [open, setOpen] = useState(false);
  return (
    <MotionPolicy level="none">
      <ActionMenu
        testId="row"
        items={[
          { key: "open", label: "打开", onSelect: () => setOpen(true) },
          { key: "noop", label: "无层" },
        ]}
      />
      {layer === "sheet" ? (
        <SlideOver open={open} onClose={() => setOpen(false)} title="侧滑" testId="layer">
          内容
        </SlideOver>
      ) : null}
      {layer === "dialog" ? (
        <Dialog open={open} onClose={() => setOpen(false)} title="对话框" testId="layer">
          内容
        </Dialog>
      ) : null}
      {layer === "antd" ? (
        <Modal open={open} onCancel={() => setOpen(false)} title="antd" destroyOnHidden transitionName="" maskTransitionName="">
          <button data-test-id="antd-inside">里面</button>
        </Modal>
      ) : null}
    </MotionPolicy>
  );
}

describe("ActionMenu 选中项打开另一层", () => {
  it.each(["sheet", "dialog"] as const)("%s:焦点进新层;新层关闭后还给触发器", async (layer) => {
    view = await mount(<Row layer={layer} />);
    const trigger = byTestId(view.host, "row");
    await pointerSelect(trigger);
    await pointerSelect(byTestId(document.body, "row-item-open"));
    await settle(20);
    const panel = document.querySelector(layer === "sheet" ? '[data-test-id="layer-panel"]' : '[role="dialog"]');
    expect(panel?.contains(document.activeElement)).toBe(true);
    await dispatch(document.activeElement ?? document.body, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await settle(20);
    expect(document.activeElement).toBe(trigger);
  });
});

describe("ActionMenu → antd Modal", () => {
  it("键盘选中打开 antd Modal,Esc 关闭后焦点回到 ⋯(antd 在 effect 里记下的打开前焦点是触发器)", async () => {
    view = await mount(<Row layer="antd" />);
    const trigger = byTestId(view.host, "row");
    trigger.focus();
    await dispatch(trigger, new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const item = byTestId(document.body, "row-item-open");
    expect(document.activeElement).toBe(item);
    await click(item);
    await settle(50);
    expect(document.querySelector(".ant-modal")).not.toBeNull();
    const inside = document.activeElement ?? document.body;
    expect(inside).not.toBe(trigger);
    await dispatch(inside, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await settle(100);
    expect(document.querySelector(".ant-modal")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe("ActionMenu 还焦点", () => {
  it("选项不开新层:焦点还给触发器;指针点选时不画键盘焦点环(focusVisible: false)", async () => {
    view = await mount(<Row layer="sheet" />);
    const trigger = byTestId(view.host, "row");
    await pointerSelect(trigger);
    const focusSpy = vi.spyOn(trigger, "focus");
    await pointerSelect(byTestId(document.body, "row-item-noop"));
    expect(document.activeElement).toBe(trigger);
    expect(focusSpy).toHaveBeenCalledWith(expect.objectContaining({ preventScroll: true, focusVisible: false }));
  });

  it("键盘 Esc 关闭:焦点还给触发器,照常显示键盘焦点环", async () => {
    view = await mount(<Row layer="sheet" />);
    const trigger = byTestId(view.host, "row");
    await dispatch(trigger, new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    const focusSpy = vi.spyOn(trigger, "focus");
    await dispatch(document.activeElement ?? document.body, new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.activeElement).toBe(trigger);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(focusSpy.mock.calls[0]?.[0]).not.toHaveProperty("focusVisible");
  });

  it("点外面的输入框关闭:焦点留在输入框,不抢回触发器", async () => {
    view = await mount(
      <>
        <Row layer="sheet" />
        <input data-test-id="elsewhere" />
      </>,
    );
    const trigger = byTestId(view.host, "row");
    await pointerSelect(trigger);
    const input = byTestId(view.host, "elsewhere") as HTMLInputElement;
    await act(async () => {
      input.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      input.focus();
    });
    await settle(10);
    expect(document.activeElement).toBe(input);
  });
});
