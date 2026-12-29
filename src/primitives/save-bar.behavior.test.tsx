// @vitest-environment happy-dom
/**
 * 用户风险:没改动也占着一条保存栏;计数语言错;放弃 / 保存点了没反应;保存中还能放弃。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionEntryScope, MotionPolicy } from "../motion-policy";
import { SaveBar, type SaveBarProps } from "./save-bar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion(true));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(true);
});

function bar(dirtyCount: number, extra: Partial<SaveBarProps> = {}) {
  return <SaveBar dirtyCount={dirtyCount} onSave={() => undefined} onDiscard={() => undefined} testId="page-save" {...extra} />;
}

describe("SaveBar", () => {
  it("dirtyCount 为 0 不渲染;大于 0 才出现中文计数", async () => {
    view = await mount(bar(0));
    expect(view.host.querySelector("[data-test-id='page-save']")).toBeNull();
    await view.rerender(bar(3));
    const root = byTestId(view.host, "page-save");
    expect(root.getAttribute("data-part")).toBe("save-bar");
    expect(root.textContent).toContain("3 项改动");
    expect(byTestId(view.host, "page-save-discard").textContent).toBe("放弃");
    expect(byTestId(view.host, "page-save-save").textContent).toBe("保存");
  });

  it("英文计数与按钮文案", async () => {
    view = await mount(bar(1, { locale: "en" }));
    expect(byTestId(view.host, "page-save").textContent).toContain("1 change");
    expect(byTestId(view.host, "page-save-discard").textContent).toBe("Discard");
    expect(byTestId(view.host, "page-save-save").textContent).toBe("Save");
    await view.rerender(bar(4, { locale: "en" }));
    expect(byTestId(view.host, "page-save").textContent).toContain("4 changes");
  });

  it("放弃 / 保存回调;busy 时放弃保持可聚焦但不可点、保存转圈", async () => {
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    view = await mount(<SaveBar dirtyCount={2} onSave={onSave} onDiscard={onDiscard} testId="page-save" />);
    await click(byTestId(view.host, "page-save-discard"));
    await click(byTestId(view.host, "page-save-save"));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
    await view.rerender(<SaveBar dirtyCount={2} onSave={onSave} onDiscard={onDiscard} busy testId="page-save" />);
    const discard = byTestId(view.host, "page-save-discard");
    expect(discard.hasAttribute("disabled")).toBe(false);
    expect(discard.getAttribute("aria-disabled")).toBe("true");
    expect(byTestId(view.host, "page-save-save").getAttribute("aria-busy")).toBe("true");
    discard.focus();
    await click(discard);
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(discard);
  });

  it("可选错误行", async () => {
    view = await mount(bar(1, { error: "保存失败，请重试" }));
    expect(byTestId(view.host, "page-save-error").textContent).toBe("保存失败，请重试");
  });

  it("入场走 easy-motion-enter;MotionEntryScope 关闭时不挂", async () => {
    installReducedMotion(false);
    view = await mount(bar(2));
    expect(byTestId(view.host, "page-save").className.split(/\s+/)).toContain("easy-motion-enter");
    await view.unmount();
    view = await mount(
      <MotionEntryScope entry={false}>
        <SaveBar dirtyCount={2} onSave={() => undefined} onDiscard={() => undefined} testId="page-save" />
      </MotionEntryScope>,
    );
    expect(byTestId(view.host, "page-save").className.split(/\s+/)).not.toContain("easy-motion-enter");
    installReducedMotion(true);
  });

  it("与 FormFooter 同一外观:白底、轮廓阴影、无半透明 / 模糊", async () => {
    view = await mount(bar(1));
    const classes = byTestId(view.host, "page-save").className.split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["bg-paper", "shadow-raised", "border-t", "sticky"]));
    expect(classes.some((name) => name.startsWith("backdrop-blur") || name.startsWith("bg-paper-deep"))).toBe(false);
    // 与吸底 FormFooter 一样是悬浮导航条要让开的底部障碍物。
    expect(byTestId(view.host, "page-save").getAttribute("data-easy-float-avoid")).toBe("true");
  });

  it("offsetBottom:写变量并放 0 宽探针(同 FormFooter)", async () => {
    view = await mount(bar(1, { offsetBottom: "56px" }));
    const root = byTestId(view.host, "page-save");
    expect(root.style.getPropertyValue("--easy-form-footer-bottom")).toBe("56px");
    expect(root.querySelector("span[aria-hidden='true']")).not.toBeNull();
  });

  it("role=region + 本地化名称;计数走常驻 status 节点,0 → n → 0 同一个节点改文字", async () => {
    view = await mount(bar(0));
    const status = byTestId(view.host, "page-save-status");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.className).toContain("sr-only");
    expect(status.textContent).toBe("");
    await view.rerender(bar(2));
    expect(byTestId(view.host, "page-save-status")).toBe(status);
    expect(status.textContent).toBe("2 项改动");
    const region = byTestId(view.host, "page-save");
    expect(region.getAttribute("role")).toBe("region");
    expect(region.getAttribute("aria-label")).toBe("未保存的更改");
    expect(region.getAttribute("aria-describedby")).toBe(status.id);
    await view.rerender(bar(0));
    expect(byTestId(view.host, "page-save-status")).toBe(status);
    expect(status.textContent).toBe("");
    await view.rerender(bar(1, { locale: "en" }));
    expect(byTestId(view.host, "page-save").getAttribute("aria-label")).toBe("Unsaved changes");
  });

  it("保存后栏卸载:焦点还给进栏之前的字段,不掉到 body", async () => {
    const page = (count: number) => (
      <>
        <input data-test-id="field" />
        {bar(count)}
      </>
    );
    view = await mount(page(1));
    byTestId(view.host, "field").focus();
    byTestId(view.host, "page-save-save").focus();
    expect(document.activeElement).toBe(byTestId(view.host, "page-save-save"));
    await view.rerender(page(0));
    await act(async () => undefined);
    expect(document.activeElement).toBe(byTestId(view.host, "field"));
  });

  it("栏卸载时焦点已在别处(宿主挪走了)就不抢", async () => {
    const page = (count: number) => (
      <>
        <input data-test-id="field" />
        <button type="button" data-test-id="elsewhere">x</button>
        {bar(count)}
      </>
    );
    view = await mount(page(1));
    byTestId(view.host, "field").focus();
    byTestId(view.host, "page-save-discard").focus();
    byTestId(view.host, "elsewhere").focus();
    await view.rerender(page(0));
    expect(document.activeElement).toBe(byTestId(view.host, "elsewhere"));
  });
});

describe("SaveBar 退场与计数换值", () => {
  const region = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-test-id='page-save']");

  it("保存 / 放弃后先淡出:退场期间仍在 DOM、带退场类、不可交互,计数定格,status 立即清空", async () => {
    installReducedMotion(false);
    view = await mount(bar(2));
    await view.rerender(bar(0));
    const el = region(view.host);
    expect(el).not.toBeNull();
    expect(el?.className.split(/\s+/)).toContain("easy-motion-exit");
    expect(el?.className.split(/\s+/)).not.toContain("easy-motion-enter");
    expect(el?.getAttribute("data-exiting")).toBe("true");
    expect(el?.hasAttribute("inert")).toBe(true);
    expect(el?.getAttribute("aria-hidden")).toBe("true");
    expect(el?.textContent).toContain("2 项改动");
    expect(byTestId(view.host, "page-save-status").textContent).toBe("");
    await settle(220);
    expect(region(view.host)).toBeNull();
  });

  it("退场结束事件(退场关键帧的 animationend)提前卸载;别的动画的结束事件不算", async () => {
    installReducedMotion(false);
    view = await mount(bar(1));
    await view.rerender(bar(0));
    const el = region(view.host) as HTMLElement;
    const end = async (name: string) => {
      const event = new Event("animationend", { bubbles: true });
      Object.defineProperty(event, "animationName", { value: name });
      await act(async () => {
        el.dispatchEvent(event);
      });
    };
    await end("easy-motion-enter");
    expect(region(view.host)).not.toBeNull();
    await end("easy-motion-exit");
    expect(region(view.host)).toBeNull();
  });

  it("退场一开始就把焦点还给进栏之前的字段(不等到卸载)", async () => {
    installReducedMotion(false);
    const page = (count: number) => (
      <>
        <input data-test-id="field" />
        {bar(count)}
      </>
    );
    view = await mount(page(1));
    byTestId(view.host, "field").focus();
    byTestId(view.host, "page-save-save").focus();
    await view.rerender(page(0));
    expect(region(view.host)).not.toBeNull();
    expect(document.activeElement).toBe(byTestId(view.host, "field"));
  });

  it("退场途中又有改动:取回成正常栏,不再带退场类,计数更新", async () => {
    installReducedMotion(false);
    view = await mount(bar(2));
    await view.rerender(bar(0));
    await view.rerender(bar(3));
    const el = region(view.host);
    expect(el?.className.split(/\s+/)).not.toContain("easy-motion-exit");
    expect(el?.hasAttribute("inert")).toBe(false);
    expect(el?.getAttribute("data-exiting")).toBeNull();
    await settle(220);
    expect(region(view.host)).not.toBeNull();
  });

  it("减少动态 / MotionPolicy none:放弃后同一次渲染里卸载,没有退场类", async () => {
    view = await mount(bar(2));
    await view.rerender(bar(0));
    expect(region(view.host)).toBeNull();
    await view.unmount();
    installReducedMotion(false);
    view = await mount(<MotionPolicy level="none">{bar(2)}</MotionPolicy>);
    expect(region(view.host)?.className.split(/\s+/)).not.toContain("easy-motion-enter");
    await view.rerender(<MotionPolicy level="none">{bar(0)}</MotionPolicy>);
    expect(region(view.host)).toBeNull();
  });

  it("计数走 ValueSwap:变化时旧文字先淡出再换成新文字;减少动态时立即替换", async () => {
    installReducedMotion(false);
    view = await mount(bar(2));
    const count = () => view?.host.querySelector<HTMLElement>("[data-part='save-bar-count'] .easy-value-swap");
    expect(count()?.dataset.swapPhase).toBe("steady");
    await view.rerender(bar(3));
    expect(count()?.dataset.swapPhase).toBe("out");
    expect(count()?.textContent).toBe("2 项改动");
    await settle(300);
    expect(count()?.textContent).toBe("3 项改动");
    // matchMedia 桩不派发 change 事件:换成减少动态要重新挂载才生效。
    await view.unmount();
    installReducedMotion(true);
    view = await mount(bar(3));
    await view.rerender(bar(5));
    expect(count()?.textContent).toBe("5 项改动");
  });

  it("计数换值未完成时放弃:退场期间定格在当时显示的数字,不再换成新数字", async () => {
    installReducedMotion(false);
    view = await mount(bar(1));
    await view.rerender(bar(2));
    await view.rerender(bar(0));
    const el = region(view.host);
    expect(el?.getAttribute("data-exiting")).toBe("true");
    expect(el?.textContent).toContain("1 项改动");
    await settle(60);
    expect(region(view.host)?.textContent).toContain("1 项改动");
    expect(region(view.host)?.textContent).not.toContain("2 项改动");
  });

  it("定格的计数保留换值阶段类:淡出中的数字不会因退场跳回全不透明", async () => {
    installReducedMotion(false);
    view = await mount(bar(1));
    await view.rerender(bar(2));
    const swap = () => region(view!.host)?.querySelector<HTMLElement>("[data-part='save-bar-count'] [data-part='value-swap']");
    expect(swap()?.dataset.swapPhase).toBe("out");
    await view.rerender(bar(0));
    expect(region(view.host)?.getAttribute("data-exiting")).toBe("true");
    expect(swap()?.className).toContain("easy-value-swap-out");
    expect(swap()?.dataset.swapPhase).toBe("out");
    expect(swap()?.textContent).toBe("1 项改动");
  });
});
