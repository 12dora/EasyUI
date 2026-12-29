import { afterEach, describe, expect, it, vi } from "vitest";

import { ACTION_TOAST_DURATION_MS, toast, toastBus } from "./toast";

afterEach(() => toast.clear());

const visible = () => toastBus.getSnapshot();

describe("toast action", () => {
  it("exports the 6s action floor", () => {
    expect(ACTION_TOAST_DURATION_MS).toBe(6000);
  });

  it("raises the default duration to the action floor, never lowers it", () => {
    const onClick = vi.fn();
    toast.success("已归档", { action: { label: "查看", onClick } });
    toast.error("提交失败", { action: { label: "重试", onClick } });
    const [ok, err] = visible();
    expect(ok?.duration).toBe(6000);
    expect(ok?.action?.label).toBe("查看");
    expect(err?.duration).toBe(15000);
  });

  it("lets an explicit duration win over the action floor", () => {
    const onClick = vi.fn();
    toast.info("已归档", { action: { label: "查看", onClick }, duration: 2000 });
    toast.info("已置顶", { action: { label: "查看", onClick }, duration: 0 });
    expect(visible().map((it) => it.duration)).toEqual([2000, 0]);
  });

  it("keeps toasts without action on the variant default and without an action key", () => {
    toast.success("已保存");
    const [item] = visible();
    expect(item?.duration).toBe(3000);
    expect(item && "action" in item).toBe(false);
  });

});

describe("toast action: undo", () => {
  it("toast.undo pushes a success toast with the labelled undo action", () => {
    const onUndo = vi.fn();
    const id = toast.undo("已删除 3 条记录", onUndo, { label: "撤销", id: "rows-delete" });
    const [item] = visible();
    expect(id).toBe("rows-delete");
    expect(item?.variant).toBe("success");
    expect(item?.duration).toBe(ACTION_TOAST_DURATION_MS);
    expect(item?.action?.label).toBe("撤销");
    item?.action?.onClick();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("toast.undo honours an explicit duration", () => {
    toast.undo("已删除", () => undefined, { label: "撤销", duration: 10000 });
    expect(visible()[0]?.duration).toBe(10000);
  });

  it("a same-id replacement carries the new action or drops it", () => {
    const first = vi.fn();
    const second = vi.fn();
    toast.success("已删除 1 条记录", { id: "del", action: { label: "撤销", onClick: first } });
    toast.success("已删除 2 条记录", { id: "del", action: { label: "撤销", onClick: second } });
    expect(visible()).toHaveLength(1);
    visible()[0]?.action?.onClick();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();

    toast.success("已删除 2 条记录", { id: "del" });
    const [item] = visible();
    expect(item?.action).toBeUndefined();
    expect(item?.duration).toBe(3000);
  });

});

describe("toast action: dedupe", () => {
  it("never merges action toasts by message: each undo keeps its own callback", () => {
    const restoreA = vi.fn();
    const restoreB = vi.fn();
    const a = toast.undo("已删除 1 条记录", restoreA, { label: "撤销" });
    const b = toast.undo("已删除 1 条记录", restoreB, { label: "撤销" });
    expect(a).not.toBe(b);
    expect(visible()).toHaveLength(2);
    visible()[0]?.action?.onClick();
    visible()[1]?.action?.onClick();
    expect(restoreA).toHaveBeenCalledTimes(1);
    expect(restoreB).toHaveBeenCalledTimes(1);
    expect(toastBus.getAccountingSnapshot().accepted).toBe(2);
  });

  it("does not let a plain same-message toast swallow an action toast", () => {
    const onUndo = vi.fn();
    toast.undo("已删除", onUndo, { label: "撤销" });
    toast.success("已删除");
    expect(visible()).toHaveLength(2);
    expect(visible()[0]?.action?.label).toBe("撤销");
    expect(visible()[1]?.action).toBeUndefined();
  });

  it("still dedupes plain toasts by (variant, message)", () => {
    toast.success("已保存");
    toast.success("已保存");
    expect(visible()).toHaveLength(1);
  });

  it("an explicit id still replaces an action toast, also in the queue", () => {
    const onClick = vi.fn();
    for (let i = 0; i < 3; i += 1) toast.info(`占位 ${i}`, { duration: 0 });
    toast.undo("已删除", () => undefined, { label: "撤销", id: "del" });
    toast.undo("已删除", onClick, { label: "撤销", id: "del" });
    const queued = toastBus.getQueueSnapshot();
    expect(queued).toHaveLength(1);
    queued[0]?.action?.onClick();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
