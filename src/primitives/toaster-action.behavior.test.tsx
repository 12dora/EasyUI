// @vitest-environment happy-dom
/**
 * User risk: an undo toast that vanishes before it can be clicked, fires the undo twice,
 * or keeps counting down while keyboard focus sits on the button loses the user's data.
 */
import { act } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { toast } from "../toast";
import { Toaster } from "./toaster";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
// 关闭走同步路径, 断言不必等退出动画
beforeAll(() => installReducedMotion());
afterEach(async () => {
  toast.clear();
  await view?.unmount();
  view = null;
});

async function renderToaster(): Promise<void> {
  view = await mount(<Toaster labels={{ dismiss: "close" }} />);
}

const cards = () => document.body.querySelectorAll("[data-test-toast]");
const actionButton = () => document.body.querySelector<HTMLButtonElement>('[data-part="toast-action"]');

describe("Toaster action", () => {
  it("renders no action part when the toast has no action", async () => {
    await renderToaster();
    toast.success("已保存", { duration: 0 });
    await settle();
    expect(cards()).toHaveLength(1);
    expect(actionButton()).toBeNull();
    expect(cards()[0]?.querySelectorAll("button")).toHaveLength(1);
  });

  it("renders the action between message and dismiss as an accent, focusable button", async () => {
    await renderToaster();
    toast.undo("已删除 3 条记录", () => undefined, { label: "撤销", duration: 0 });
    await settle();
    const button = actionButton();
    expect(button).not.toBeNull();
    if (!button) return;
    expect(button.tagName).toBe("BUTTON");
    expect(button.type).toBe("button");
    expect(button.textContent).toBe("撤销");
    expect(button.hasAttribute("aria-label")).toBe(false);
    expect(button.className).toContain("text-[rgb(var(--amber))]");
    expect(button.className).toContain("pointer-events-auto");
    expect(button.className).toContain("shrink-0");
    expect(button.className).toContain("focus-visible:outline-2");
    const buttons = [...(cards()[0]?.querySelectorAll("button") ?? [])];
    expect(buttons.map((b) => b.getAttribute("data-part") ?? b.getAttribute("aria-label"))).toEqual(["toast-action", "close"]);
    expect(button.previousElementSibling?.className).toContain("min-w-0");
    expect(cards()[0]?.getAttribute("role")).toBe("status");
  });

  it("runs onClick once and dismisses on click, even on a double click", async () => {
    await renderToaster();
    const onUndo = vi.fn();
    toast.undo("已删除", onUndo, { label: "撤销", duration: 0 });
    await settle();
    const button = actionButton();
    if (!button) throw new Error("action missing");
    await act(async () => {
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(cards()).toHaveLength(0);
  });

  it("swaps to the replacement's action on a same-id replacement, and drops it when omitted", async () => {
    await renderToaster();
    const first = vi.fn();
    const second = vi.fn();
    toast.success("已删除 1 条", { id: "del", duration: 0, action: { label: "撤销", onClick: first } });
    await settle();
    toast.success("已删除 2 条", { id: "del", duration: 0, action: { label: "恢复", onClick: second } });
    await settle();
    expect(actionButton()?.textContent).toBe("恢复");
    toast.success("已删除 2 条", { id: "del", duration: 0 });
    await settle();
    expect(cards()).toHaveLength(1);
    expect(actionButton()).toBeNull();
    toast.success("已删除 3 条", { id: "del", duration: 0, action: { label: "撤销", onClick: second } });
    await settle();
    const button = actionButton();
    if (!button) throw new Error("action missing");
    await click(button);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });

});

describe("Toaster action: timing", () => {
  it("pauses the countdown while the action button holds focus", async () => {
    await renderToaster();
    toast.undo("已删除", () => undefined, { label: "撤销", duration: 60 });
    await settle();
    const button = actionButton();
    if (!button) throw new Error("action missing");
    await act(async () => button.focus());
    await settle(150);
    expect(cards()).toHaveLength(1);
    await act(async () => button.blur());
    await settle(150);
    expect(cards()).toHaveLength(0);
  });

  it("auto-dismisses an action toast after its duration when untouched", async () => {
    await renderToaster();
    toast.undo("已删除", () => undefined, { label: "撤销", duration: 40 });
    await settle();
    expect(cards()).toHaveLength(1);
    await settle(120);
    expect(cards()).toHaveLength(0);
  });

  it("keeps a same-id replacement pushed from inside onClick (reduced motion)", async () => {
    await renderToaster();
    const onUndo = () => {
      toast.success("已恢复", { id: "del", duration: 0 });
    };
    toast.undo("已删除", onUndo, { label: "撤销", id: "del", duration: 0 });
    await settle();
    const button = actionButton();
    if (!button) throw new Error("action missing");
    await click(button);
    await settle();
    expect(cards()).toHaveLength(1);
    expect(cards()[0]?.textContent).toContain("已恢复");
    expect(actionButton()).toBeNull();
  });

});

describe("Toaster action: focus restore", () => {
  it("returns focus to the element focused before the toaster after the action", async () => {
    const field = document.createElement("input");
    document.body.appendChild(field);
    try {
      await renderToaster();
      await act(async () => field.focus());
      toast.undo("已删除", () => undefined, { label: "撤销", duration: 0 });
      await settle();
      const button = actionButton();
      if (!button) throw new Error("action missing");
      await act(async () => button.focus());
      expect(document.activeElement).toBe(button);
      await click(button);
      await settle();
      expect(cards()).toHaveLength(0);
      expect(document.activeElement).toBe(field);
    } finally {
      field.remove();
    }
  });

  it("returns focus after the dismiss button too", async () => {
    const field = document.createElement("input");
    document.body.appendChild(field);
    try {
      await renderToaster();
      await act(async () => field.focus());
      toast.success("已保存", { duration: 0 });
      await settle();
      const close = document.body.querySelector<HTMLButtonElement>('[data-test-toast] button[aria-label="close"]');
      if (!close) throw new Error("dismiss missing");
      await act(async () => close.focus());
      await click(close);
      await settle();
      expect(document.activeElement).toBe(field);
    } finally {
      field.remove();
    }
  });

  it("does not steal focus that onClick moved elsewhere, nor restore to a removed element", async () => {
    const field = document.createElement("input");
    const dialogField = document.createElement("input");
    document.body.append(field, dialogField);
    try {
      await renderToaster();
      await act(async () => field.focus());
      toast.undo("已删除", () => dialogField.focus(), { label: "撤销", duration: 0 });
      await settle();
      const button = actionButton();
      if (!button) throw new Error("action missing");
      await act(async () => button.focus());
      await click(button);
      await settle();
      expect(document.activeElement).toBe(dialogField);

      toast.undo("已删除", () => undefined, { label: "撤销", duration: 0 });
      await settle();
      const again = actionButton();
      if (!again) throw new Error("action missing");
      await act(async () => again.focus());
      dialogField.remove();
      await click(again);
      await settle();
      expect(document.activeElement).not.toBe(dialogField);
    } finally {
      field.remove();
      dialogField.remove();
    }
  });
});
