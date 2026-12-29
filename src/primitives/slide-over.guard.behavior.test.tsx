// @vitest-environment happy-dom
/**
 * 用户风险:承载新建表单的滑出面板,误点遮罩、按 Esc 或点 × 就把填了一半的单据整张丢掉;
 * 页脚「取消」与 × 走两套逻辑时,一个问、一个不问。这里断言 `confirmClose` 与 `useGuardedClose`:
 * 脏时三条出口都先问「放弃未保存的修改？」,只有「放弃」才关;不脏直接关;提交中一律不关、不问;
 * 以及新档位 2xl 的宽度。
 */
import { act, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SlideOver, useGuardedClose, type SlideOverProps } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion(true));

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function find(testId: string): HTMLElement | null {
  return document.body.querySelector<HTMLElement>(`[data-test-id='${testId}']`);
}

function node(testId: string): HTMLElement {
  const found = find(testId);
  if (!found) throw new Error(`missing ${testId}`);
  return found;
}

function sheet(props: Partial<SlideOverProps> = {}) {
  return (
    <SlideOver open onClose={() => undefined} title="新建客户" testId="so" {...props}>
      <input data-test-id="name" />
    </SlideOver>
  );
}

const DIRTY = { when: true, testId: "guard" } as const;

async function pressEscape() {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
}

describe("SlideOver confirmClose", () => {
  it("脏时 ×:先弹确认(中文缺省文案),不调 onClose;「放弃」后才关", async () => {
    const onClose = vi.fn();
    view = await mount(sheet({ onClose, confirmClose: DIRTY }));
    await click(node("so-close"));
    expect(onClose).not.toHaveBeenCalled();
    expect(node("guard-title").textContent).toBe("放弃未保存的修改？");
    expect(node("guard-leave").textContent).toBe("放弃");
    expect(node("guard-stay").textContent).toBe("继续编辑");
    expect(document.activeElement).toBe(node("guard-stay"));
    await click(node("guard-leave"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(find("guard")).toBeNull();
  });

  it("「继续编辑」:收起确认,面板留着,onClose 不调", async () => {
    const onClose = vi.fn();
    view = await mount(sheet({ onClose, confirmClose: DIRTY }));
    await click(node("so-backdrop"));
    await click(node("guard-stay"));
    expect(onClose).not.toHaveBeenCalled();
    expect(find("guard")).toBeNull();
    expect(find("so")).not.toBeNull();
  });

  it("脏时 Esc:第一次弹确认,确认打开时再按 Esc 只收起确认(= 继续编辑)", async () => {
    const onClose = vi.fn();
    view = await mount(sheet({ onClose, confirmClose: DIRTY }));
    await pressEscape();
    expect(find("guard")).not.toBeNull();
    await pressEscape();
    expect(find("guard")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("不脏(when 假)或没给 confirmClose:× / 遮罩 / Esc 直接关", async () => {
    const onClose = vi.fn();
    view = await mount(sheet({ onClose, confirmClose: { when: false, testId: "guard" } }));
    await click(node("so-close"));
    await click(node("so-backdrop"));
    await pressEscape();
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(find("guard")).toBeNull();
  });

  it("busy:脏也不问、不关", async () => {
    const onClose = vi.fn();
    view = await mount(sheet({ onClose, busy: true, confirmClose: DIRTY }));
    await pressEscape();
    await click(node("so-backdrop"));
    await click(node("so-close"));
    expect(find("guard")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("文案:宿主逐项覆盖;locale=en 取英文目录", async () => {
    view = await mount(sheet({ confirmClose: { ...DIRTY, title: "放弃本次登记？", body: "已填内容不会保存。", confirm: "放弃登记", cancel: "返回" } }));
    await click(node("so-close"));
    expect(node("guard-title").textContent).toBe("放弃本次登记？");
    expect(node("guard-description").textContent).toBe("已填内容不会保存。");
    expect(node("guard-leave").textContent).toBe("放弃登记");
    expect(node("guard-stay").textContent).toBe("返回");
    await view.unmount();
    view = await mount(sheet({ confirmClose: { ...DIRTY, locale: "en" } }));
    await click(node("so-close"));
    expect(node("guard-title").textContent).toBe("Discard unsaved changes?");
  });

  it("size=2xl:60rem,不超过视口", async () => {
    view = await mount(sheet({ size: "2xl" }));
    expect(node("so-panel").classList.contains("w-[min(60rem,100vw)]")).toBe(true);
  });
});

/** 宿主页脚的「取消」:与 × 走同一个确认。 */
function FooterCancel({ dirty, onClosed }: { dirty: boolean; onClosed: () => void }) {
  const [open, setOpen] = useState(true);
  const close = () => {
    setOpen(false);
    onClosed();
  };
  const guard = { when: dirty, testId: "footer-guard" };
  const { requestClose, dialog } = useGuardedClose(close, guard);
  return (
    <SlideOver open={open} onClose={close} confirmClose={guard} title="新建" footer={<button type="button" data-test-id="cancel" onClick={requestClose}>取消</button>} testId="so">
      <p>正文</p>
      {dialog}
    </SlideOver>
  );
}

describe("useGuardedClose", () => {
  it("脏时页脚取消先问,「放弃」后关", async () => {
    const onClosed = vi.fn();
    view = await mount(<FooterCancel dirty onClosed={onClosed} />);
    await click(node("cancel"));
    expect(onClosed).not.toHaveBeenCalled();
    await click(node("footer-guard-leave"));
    expect(onClosed).toHaveBeenCalledTimes(1);
  });

  it("不脏时页脚取消直接关,不渲染确认", async () => {
    const onClosed = vi.fn();
    view = await mount(<FooterCancel dirty={false} onClosed={onClosed} />);
    await click(node("cancel"));
    expect(onClosed).toHaveBeenCalledTimes(1);
    expect(find("footer-guard")).toBeNull();
  });
});
