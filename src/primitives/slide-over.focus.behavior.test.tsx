// @vitest-environment happy-dom
/**
 * 用户风险:焦点落到背景上时 Tab 逃出模态面板;反过来面板又不能抢走它上面那一层的焦点 ——
 * 嵌套对话框、从面板里弹出并传送到 body 的浮层、antd 关闭后仍挂在 DOM 上的隐藏模态。
 */
import { act } from "react";
import { createPortal } from "react-dom";
import { afterEach, describe, expect, it } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
const extras: HTMLElement[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  for (const node of extras.splice(0)) node.remove();
});

function node(testId: string): HTMLElement {
  const found = document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

function backgroundButton(): HTMLButtonElement {
  const button = document.createElement("button");
  button.textContent = "背景按钮";
  document.body.prepend(button);
  extras.push(button);
  return button;
}

async function pressTab(shiftKey = false) {
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true }));
  });
}

interface Options {
  dialog?: boolean;
  popover?: boolean;
}

function sheet(options: Options = {}) {
  return (
    <SlideOver open onClose={() => undefined} label="目录与笔记" labels={{ close: "收起" }} testId="sheet">
      <button type="button" data-test-id="inside-a">甲</button>
      <button type="button" data-test-id="inside-b">乙</button>
      <Dialog open={options.dialog ?? false} onClose={() => undefined} title="嵌套" labels={{ close: "关闭" }} testId="dlg">
        <button type="button" data-test-id="dlg-last">确定</button>
      </Dialog>
      {options.popover
        ? createPortal(
            <div data-test-id="pop">
              <input data-test-id="pop-a" />
              <input data-test-id="pop-b" />
            </div>,
            document.body,
          )
        : null}
    </SlideOver>
  );
}

const panelButtons = () => Array.from(node("sheet-panel").querySelectorAll<HTMLElement>("button"));

describe("SlideOver 焦点拉回", () => {
  it("焦点在背景上:Tab 拉回首个,Shift+Tab 拉回末个", async () => {
    const outside = backgroundButton();
    view = await mount(sheet());
    outside.focus();
    await pressTab();
    expect(document.activeElement).toBe(panelButtons()[0]);
    outside.focus();
    await pressTab(true);
    expect(document.activeElement).toBe(panelButtons().at(-1));
  });

  it("焦点在 body 上时 Tab 也拉回面板", async () => {
    view = await mount(sheet());
    (document.activeElement as HTMLElement | null)?.blur();
    await pressTab();
    expect(node("sheet-panel").contains(document.activeElement)).toBe(true);
  });

  it("嵌套对话框:末个控件 Tab 回到对话框自己的首个,面板不接管", async () => {
    view = await mount(sheet());
    await view.rerender(sheet({ dialog: true }));
    await settle(10);
    const items = Array.from(node("dlg-panel").querySelectorAll<HTMLElement>("button"));
    items.at(-1)!.focus();
    await pressTab();
    expect(document.activeElement).toBe(items[0]);
    expect(node("sheet-panel").contains(document.activeElement)).toBe(false);
  });

  it("面板之后挂上的隐藏 aria-modal(display:none)不让面板失效", async () => {
    const outside = backgroundButton();
    view = await mount(sheet());
    const hidden = document.createElement("div");
    hidden.setAttribute("role", "dialog");
    hidden.setAttribute("aria-modal", "true");
    hidden.style.display = "none";
    document.body.appendChild(hidden);
    extras.push(hidden);
    outside.focus();
    await pressTab();
    expect(document.activeElement).toBe(panelButtons()[0]);
  });

  it("面板里弹出、传送到 body 的浮层:Tab 在浮层输入框之间移动,不被拉回", async () => {
    view = await mount(sheet());
    await view.rerender(sheet({ popover: true }));
    const first = node("pop-a");
    first.focus();
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => {
      first.dispatchEvent(event);
    });
    expect(event.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(first);
  });
});
