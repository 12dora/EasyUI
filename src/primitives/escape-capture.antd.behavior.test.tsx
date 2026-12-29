// @vitest-environment happy-dom
/**
 * Esc 层栈与真实 antd 弹层的配合。
 * 用户风险:SlideOver / Dialog 上面打开 antd Drawer,按 Esc 关掉的是下面那层,Drawer 本身关不掉;
 * 对话框里展开日期面板时按 Esc,整个对话框连同未保存的草稿一起关掉。
 */
import { ConfigProvider, DatePicker, Drawer, Modal } from "antd";
import { act, useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FieldDatePicker, FieldRangePicker } from "../antd/field-adapter-date";
import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "./dialog";
import { useEscapeCapture } from "./escape-capture";
import { SlideOver } from "./slide-over";
import { PeriodPicker } from "./period-picker";
import { periodOf } from "./period-picker-model";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

async function esc(target: EventTarget): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(async () => {
    target.dispatchEvent(event);
  });
  await settle(20);
  return event;
}

async function focus(element: HTMLElement): Promise<void> {
  await act(async () => element.focus());
}

/** rc-trigger 在 mousedown 判定:发完整指针序列。 */
async function press(element: Element): Promise<void> {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

type Host = "slide" | "dialog";

function HostLayer({ kind, onClose, children }: { kind: Host; onClose: () => void; children: ReactNode }) {
  if (kind === "slide") {
    return (
      <SlideOver open onClose={onClose} label="详情" testId="host">
        {children}
      </SlideOver>
    );
  }
  return (
    <Dialog open onClose={onClose} title="编辑" testId="host">
      {children}
    </Dialog>
  );
}

describe("antd 模态盖在库的模态层上", () => {
  for (const kind of ["slide", "dialog"] as const) {
    it(`Drawer 盖在 ${kind} 上(焦点在外层 .ant-drawer):Esc 关 Drawer,下面那层不动`, async () => {
      const hostClose = vi.fn();
      const drawerClose = vi.fn();
      const tree = (open: boolean) => (
        <HostLayer kind={kind} onClose={hostClose}>
          <Drawer open={open} onClose={drawerClose} title="明细">
            正文
          </Drawer>
        </HostLayer>
      );
      view = await mount(tree(false));
      await settle(50);
      await view.rerender(tree(true));
      await settle(100);
      const drawer = document.querySelector<HTMLElement>(".ant-drawer");
      if (!drawer) throw new Error("Drawer 未渲染");
      await focus(drawer);
      // 前提:焦点不在带 aria-modal 的面板里,而是在包着它的容器上(按焦点判断会漏掉这种)。
      expect(document.activeElement?.closest('[aria-modal="true"]')).toBeNull();
      const event = await esc(document.activeElement ?? document.body);
      expect(event.defaultPrevented).toBe(false);
      expect(hostClose).not.toHaveBeenCalled();
      expect(drawerClose).toHaveBeenCalledTimes(1);
    });

    it(`Modal 盖在 ${kind} 上:Esc 关 Modal,下面那层不动`, async () => {
      const hostClose = vi.fn();
      const modalCancel = vi.fn();
      const tree = (open: boolean) => (
        <HostLayer kind={kind} onClose={hostClose}>
          <Modal open={open} onCancel={modalCancel} title="确认">
            正文
          </Modal>
        </HostLayer>
      );
      view = await mount(tree(false));
      await settle(50);
      await view.rerender(tree(true));
      await settle(100);
      const modal = document.querySelector<HTMLElement>('.ant-modal [aria-modal="true"], .ant-modal[aria-modal="true"]') ?? document.querySelector<HTMLElement>(".ant-modal");
      if (!modal) throw new Error("Modal 未渲染");
      await focus(modal);
      await esc(document.activeElement ?? document.body);
      expect(hostClose).not.toHaveBeenCalled();
      expect(modalCancel).toHaveBeenCalledTimes(1);
    });
  }

  it("Drawer 关闭后(面板仍挂在 DOM 上):Esc 照常关下面的侧滑", async () => {
    const hostClose = vi.fn();
    const tree = (open: boolean) => (
      <HostLayer kind="slide" onClose={hostClose}>
        <button type="button" data-test-id="inside" />
        {/* 关掉动效:happy-dom 不发 transitionend,离场动画结束不了;真机里离场结束后面板同样 display:none。 */}
        <ConfigProvider theme={{ token: { motion: false } }}>
          <Drawer open={open} onClose={() => undefined} title="明细">
            正文
          </Drawer>
        </ConfigProvider>
      </HostLayer>
    );
    view = await mount(tree(true));
    await settle(100);
    await view.rerender(tree(false));
    await settle(400);
    const inside = document.querySelector<HTMLElement>("[data-test-id='inside']");
    if (!inside) throw new Error("侧滑内容未渲染");
    await focus(inside);
    await esc(inside);
    expect(hostClose).toHaveBeenCalledTimes(1);
  });
});

describe("对话框里的日期选择器", () => {
  async function openAndEsc(trigger: HTMLInputElement, dialogClose: ReturnType<typeof vi.fn>) {
    await focus(trigger);
    await press(trigger);
    expect(document.querySelector(".ant-picker-dropdown")).not.toBeNull();
    await esc(trigger);
    expect(dialogClose).not.toHaveBeenCalled();
    await esc(trigger);
    expect(dialogClose).toHaveBeenCalledTimes(1);
  }

  it("FieldDatePicker:第一次 Esc 只收面板(onOpenChange(false)),第二次才关对话框", async () => {
    const dialogClose = vi.fn();
    const openChange = vi.fn();
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <FieldDatePicker onOpenChange={openChange} testId="date" />
      </Dialog>,
    );
    const input = document.querySelector<HTMLInputElement>("[data-test-id='date'] input, input[data-test-id='date']");
    if (!input) throw new Error("日期输入框未渲染");
    await openAndEsc(input, dialogClose);
    expect(openChange).toHaveBeenCalledWith(true);
    expect(openChange).toHaveBeenLastCalledWith(false);
  });

  it("受控 open 的 FieldDatePicker:Esc 回调 onOpenChange(false),由宿主关面板", async () => {
    const dialogClose = vi.fn();
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
          <FieldDatePicker open={open} onOpenChange={setOpen} testId="date" />
          <span data-test-id="state">{open ? "open" : "closed"}</span>
        </Dialog>
      );
    }
    view = await mount(<Harness />);
    await settle(50);
    const input = document.querySelector<HTMLInputElement>("[data-test-id='date'] input, input[data-test-id='date']");
    if (!input) throw new Error("日期输入框未渲染");
    await focus(input);
    await esc(input);
    expect(dialogClose).not.toHaveBeenCalled();
    expect(document.querySelector("[data-test-id='state']")?.textContent).toBe("closed");
  });

  it("FieldRangePicker:第一次 Esc 只收面板", async () => {
    const dialogClose = vi.fn();
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <FieldRangePicker testId="range" />
      </Dialog>,
    );
    await settle(20);
    const input = document.querySelector<HTMLInputElement>("input[data-test-id='range-start']");
    if (!input) throw new Error("区间输入框未渲染");
    await openAndEsc(input, dialogClose);
  });

  it("PeriodPicker 周档:第一次 Esc 只收面板", async () => {
    const dialogClose = vi.fn();
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <PeriodPicker value={periodOf("week", "2026-10-15")} onChange={() => undefined} granularities={["week"]} testId="week" />
      </Dialog>,
    );
    const input = document.querySelector<HTMLInputElement>("[data-test-id='week'] input");
    if (!input) throw new Error("周输入框未渲染");
    await openAndEsc(input, dialogClose);
  });

  it("宿主自己的 antd 弹层按 README 写法登记(受控 open + useEscapeCapture):第一次 Esc 只收弹层", async () => {
    const dialogClose = vi.fn();
    function HostPicker() {
      const [open, setOpen] = useState(false);
      useEscapeCapture(open, () => setOpen(false));
      return <DatePicker open={open} onOpenChange={setOpen} />;
    }
    view = await mount(
      <Dialog open onClose={dialogClose} title="编辑" testId="dlg">
        <HostPicker />
      </Dialog>,
    );
    const input = document.querySelector<HTMLInputElement>(".ant-picker input");
    if (!input) throw new Error("日期输入框未渲染");
    await openAndEsc(input, dialogClose);
  });
});
