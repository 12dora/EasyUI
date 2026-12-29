// @vitest-environment happy-dom
/**
 * 用户风险:`initialFocusRef` 只认真实元素,拿到的是组件句柄(`{ focus() }`,如 `Field*` 的 ref)时宿主得自己转成元素。
 * 这里钉住 Dialog / SlideOver 对「元素」与「句柄」两种目标都把首个焦点交过去,不给时仍落在面板上;
 * 句柄的 focus() 什么都没做(禁用 / 未挂载)或抛错时,焦点回落到面板里,不留在模态背后,Tab 环绕照常安装。
 */
import { createRef, type RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { InitialFocusTarget } from "./focus-trap";
import { Dialog } from "./dialog";
import { SlideOver } from "./slide-over";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function handleRef(focus: () => void): RefObject<InitialFocusTarget | null> {
  const ref = createRef<InitialFocusTarget | null>();
  ref.current = { focus };
  return ref;
}

describe("initialFocusRef 接受句柄", () => {
  it("Dialog:句柄的 focus() 在打开时被调用,把焦点交给面板里的控件时容器不抢", async () => {
    const inner = createRef<HTMLInputElement>();
    const focus = vi.fn(() => inner.current?.focus());
    view = await mount(
      <Dialog open onClose={() => undefined} title="备注" initialFocusRef={handleRef(focus)}>
        <input ref={inner} aria-label="备注" />
      </Dialog>,
    );
    expect(focus).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(inner.current);
  });

  it("句柄 focus() 是空操作:焦点回落到面板里(第一个可聚焦项或面板本身),不留在模态背后", async () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    const focus = vi.fn();
    view = await mount(
      <Dialog open onClose={() => undefined} title="备注" initialFocusRef={handleRef(focus)}>
        <p>正文</p>
      </Dialog>,
    );
    const dialog = document.body.querySelector("[role='dialog']");
    expect(focus).toHaveBeenCalledTimes(1);
    expect(dialog?.contains(document.activeElement)).toBe(true);
    await view.unmount();
    view = null;
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it("句柄 focus() 抛错:不冒泡到错误边界,焦点回落到面板里", async () => {
    const focus = vi.fn(() => {
      throw new Error("handle gone");
    });
    view = await mount(
      <SlideOver open onClose={() => undefined} label="编辑" initialFocusRef={handleRef(focus)}>
        <button type="button">确定</button>
      </SlideOver>,
    );
    const panel = document.body.querySelector("[role='dialog']");
    expect(focus).toHaveBeenCalledTimes(1);
    expect(panel?.contains(document.activeElement)).toBe(true);
  });

  it("SlideOver:同样接受句柄", async () => {
    const focus = vi.fn();
    view = await mount(
      <SlideOver open onClose={() => undefined} label="编辑" initialFocusRef={handleRef(focus)}>
        <p>正文</p>
      </SlideOver>,
    );
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("元素目标照旧;不给时焦点落在面板上", async () => {
    const field = createRef<HTMLInputElement>();
    view = await mount(
      <Dialog open onClose={() => undefined} title="备注" initialFocusRef={field}>
        <input ref={field} aria-label="备注" />
      </Dialog>,
    );
    expect(document.activeElement).toBe(field.current);
    await view.unmount();
    view = await mount(
      <Dialog open onClose={() => undefined} title="备注">
        <input aria-label="备注" />
      </Dialog>,
    );
    expect(document.activeElement).toBe(document.body.querySelector("[role='dialog']"));
  });
});
