// @vitest-environment happy-dom
/**
 * 全库唯一的 Esc 机制(文档级「层栈 + 捕获」):最上面那层先收、并消费这次按键,下一层要等下一次 Esc。
 * 用户风险:图表 / 菜单 / 浮层放在对话框或侧滑里,第一次 Esc 就把整个对话框关掉(表单未保存);
 * 提交中的对话框把 Esc 漏给下面的侧滑;输入法组字时按 Esc 关掉了对话框。
 */
import { act, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LineChart } from "../charts/line-chart";
import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ActionMenu } from "./action-menu";
import { Dialog } from "./dialog";
import { useEscapeCapture } from "./escape-capture";
import { escapeLayerCount } from "./escape-stack";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function q(testId: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
}

async function key(target: EventTarget, name: string, init: KeyboardEventInit = {}): Promise<KeyboardEvent> {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

/** 受控的一层:关了就真的不再渲染(和宿主写法一致)。 */
function useLayer(initial = true) {
  const [open, setOpen] = useState(initial);
  return { open, close: () => setOpen(false), show: () => setOpen(true) };
}

const MONTHS = [
  { label: "2024-01", value: 120 },
  { label: "2024-02", value: 80 },
];

describe("useEscapeCapture — 图表在对话框里", () => {
  function ChartInDialog({ onClose }: { onClose: () => void }) {
    return (
      <Dialog open onClose={onClose} title="趋势" testId="dlg">
        <LineChart data={MONTHS} testId="chart" />
      </Dialog>
    );
  }

  it("第一次 Esc 只收提示框,第二次才关对话框", async () => {
    const onClose = vi.fn();
    view = await mount(<ChartInDialog onClose={onClose} />);
    const svg = q("chart")?.querySelector("svg");
    if (!svg) throw new Error("图表未渲染");
    await key(svg, "ArrowRight");
    expect(q("chart")?.querySelector("[data-part='chart-tooltip']")).not.toBeNull();
    const first = await key(svg, "Escape");
    expect(first.defaultPrevented).toBe(true);
    expect(q("chart")?.querySelector("[data-part='chart-tooltip']")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await key(svg, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("useEscapeCapture — 嵌套对话框 + 菜单", () => {
  function Nested() {
    const outer = useLayer();
    const inner = useLayer();
    return (
      <Dialog open={outer.open} onClose={outer.close} title="外层" testId="outer" motion="none">
        <Dialog open={inner.open} onClose={inner.close} title="内层" testId="inner" motion="none">
          <ActionMenu items={[{ key: "edit", label: "编辑" }]} testId="row" />
        </Dialog>
      </Dialog>
    );
  }

  it("同一次提交里一起打开:Esc 依次关菜单 → 内层 → 外层", async () => {
    view = await mount(<Nested />);
    const trigger = q("row");
    if (!trigger) throw new Error("菜单触发器未渲染");
    await click(trigger);
    expect(q("row-menu")).not.toBeNull();

    await key(document.activeElement ?? document, "Escape");
    expect(q("row-menu")).toBeNull();
    expect(q("inner-panel")).not.toBeNull();
    expect(document.activeElement).toBe(trigger);

    await key(document.activeElement ?? document, "Escape");
    expect(q("inner-panel")).toBeNull();
    expect(q("outer-panel")).not.toBeNull();

    await key(document, "Escape");
    expect(q("outer-panel")).toBeNull();
    expect(escapeLayerCount()).toBe(0);
  });

  it("父层每次渲染换新的 onClose 也不会爬到子层上面", async () => {
    function Rerendering() {
      const [tick, setTick] = useState(0);
      const inner = useLayer();
      return (
        <Dialog open onClose={() => setTick(tick + 1)} title={`外层 ${tick}`} testId="outer" motion="none">
          <button type="button" data-test-id="bump" onClick={() => setTick(tick + 1)} />
          <Dialog open={inner.open} onClose={inner.close} title="内层" testId="inner" motion="none">
            正文
          </Dialog>
        </Dialog>
      );
    }
    view = await mount(<Rerendering />);
    await click(byTestId(document.body, "bump"));
    await key(document, "Escape");
    expect(q("inner-panel")).toBeNull();
    expect(q("outer-title")?.textContent).toBe("外层 1");
  });
});

describe("useEscapeCapture — 侧滑里的菜单与提交中的对话框", () => {
  it("侧滑里打开的菜单:第一次 Esc 只关菜单,第二次关侧滑", async () => {
    const onClose = vi.fn();
    view = await mount(
      <SlideOver open onClose={onClose} label="详情" testId="sheet">
        <ActionMenu items={[{ key: "edit", label: "编辑" }]} testId="row" />
      </SlideOver>,
    );
    const trigger = q("row");
    if (!trigger) throw new Error("菜单触发器未渲染");
    await click(trigger);
    const item = q("row-menu")?.querySelector("[role='menuitem']");
    if (!item) throw new Error("菜单未打开");
    await key(item, "Escape");
    expect(q("row-menu")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await key(document.activeElement ?? document, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("侧滑上的对话框 busy:Esc 被对话框接住,两层都不关", async () => {
    const sheetClose = vi.fn();
    const dialogClose = vi.fn();
    view = await mount(
      <SlideOver open onClose={sheetClose} label="详情" testId="sheet">
        <Dialog open onClose={dialogClose} title="提交中" busy testId="dlg">
          正文
        </Dialog>
      </SlideOver>,
    );
    const event = await key(document, "Escape");
    expect(event.defaultPrevented).toBe(true);
    expect(sheetClose).not.toHaveBeenCalled();
    expect(dialogClose).not.toHaveBeenCalled();
  });
});

describe("useEscapeCapture — 不消费的情况", () => {
  function InDialog({ onClose, children }: { onClose: () => void; children: ReactNode }) {
    return (
      <Dialog open onClose={onClose} title="编辑" testId="dlg">
        {children}
      </Dialog>
    );
  }

  it("输入法组字中的 Esc 不关对话框", async () => {
    const onClose = vi.fn();
    view = await mount(
      <InDialog onClose={onClose}>
        <input data-test-id="name" />
      </InDialog>,
    );
    const input = q("name");
    if (!input) throw new Error("输入框未渲染");
    const composing = await key(input, "Escape", { isComposing: true });
    expect(composing.defaultPrevented).toBe(false);
    await key(input, "Escape", { keyCode: 229 });
    expect(onClose).not.toHaveBeenCalled();
    await key(input, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("焦点在展开着的 combobox 上:由控件先收下拉,对话框不关", async () => {
    const onClose = vi.fn();
    view = await mount(
      <InDialog onClose={onClose}>
        <input role="combobox" aria-expanded="true" aria-controls="list" data-test-id="select" />
      </InDialog>,
    );
    const select = q("select");
    if (!select) throw new Error("下拉未渲染");
    const event = await key(select, "Escape");
    expect(event.defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("焦点在盖在上面的别家模态层里(后打开、挂在 body 末尾):侧滑让出 Esc", async () => {
    const onClose = vi.fn();
    view = await mount(
      <>
        <SlideOver open onClose={onClose} label="详情" testId="sheet">
          正文
        </SlideOver>
        {createPortal(
          <div role="dialog" aria-modal="true">
            <button type="button" data-test-id="foreign" />
          </div>,
          document.body,
        )}
      </>,
    );
    const foreign = q("foreign");
    if (!foreign) throw new Error("别家模态未渲染");
    const event = await key(foreign, "Escape");
    expect(event.defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("别家模态盖在上面、焦点不在它的 aria-modal 节点里(落在外层容器):侧滑照样让出", async () => {
    const onClose = vi.fn();
    view = await mount(
      <>
        <SlideOver open onClose={onClose} label="详情" testId="sheet">
          正文
        </SlideOver>
        {createPortal(
          <div tabIndex={-1} data-test-id="foreign-wrap">
            <div role="dialog" aria-modal="true">
              内容
            </div>
          </div>,
          document.body,
        )}
      </>,
    );
    const wrap = q("foreign-wrap");
    if (!wrap) throw new Error("别家模态未渲染");
    const event = await key(wrap, "Escape");
    expect(event.defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it("别家模态在下面(先打开)、对话框从它里面打开:Esc 关对话框", async () => {
    const onClose = vi.fn();
    view = await mount(
      <div role="dialog" aria-modal="true">
        <InDialog onClose={onClose}>
          <button type="button" data-test-id="inside" />
        </InDialog>
      </div>,
    );
    const inside = q("inside");
    if (!inside) throw new Error("对话框内容未渲染");
    await key(inside, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("别家模态已隐藏(display:none 仍挂在 DOM 上):不算盖在上面,侧滑照常关", async () => {
    const onClose = vi.fn();
    view = await mount(
      <>
        <SlideOver open onClose={onClose} label="详情" testId="sheet">
          <button type="button" data-test-id="inside" />
        </SlideOver>
        <div style={{ display: "none" }}>
          <div role="dialog" aria-modal="true" />
        </div>
      </>,
    );
    const inside = q("inside");
    if (!inside) throw new Error("侧滑内容未渲染");
    await key(inside, "Escape");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("useEscapeCapture — 栈与监听", () => {
  function Layer({ name, onEscape }: { name: string; onEscape: (name: string) => void }) {
    useEscapeCapture(true, () => onEscape(name));
    return null;
  }

  it("后激活的层在上;全部卸载后监听移除、栈清空", async () => {
    const onEscape = vi.fn();
    function Harness() {
      const [second, setSecond] = useState(false);
      return (
        <>
          <Layer name="first" onEscape={onEscape} />
          {second ? <Layer name="second" onEscape={onEscape} /> : null}
          <button type="button" data-test-id="add" onClick={() => setSecond(true)} />
        </>
      );
    }
    view = await mount(<Harness />);
    await click(byTestId(document.body, "add"));
    await key(document, "Escape");
    expect(onEscape).toHaveBeenLastCalledWith("second");
    await view.unmount();
    view = null;
    expect(escapeLayerCount()).toBe(0);
    const after = await key(document, "Escape");
    expect(after.defaultPrevented).toBe(false);
  });
});
