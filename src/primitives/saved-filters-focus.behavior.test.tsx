// @vitest-environment happy-dom
/**
 * 用户风险:删掉一枚胶囊后焦点掉到 body,键盘用户得从页首重来;换账号后上一个账号的「撤销」还挂着,
 * 点了把条目恢复到别人名下;名称上限与服务端字段不一致;已达上限却只看到笼统的「保存失败」。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";

import { byTestId, click, fill, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { toastBus } from "../toast";
import { SavedFilterBar } from "./saved-filters";
import type { SavedFilter } from "./saved-filters-store";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});
beforeEach(() => toastBus.clear());

type Item = SavedFilter<{ q: string }>;
const make = (n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, label: `筛选${i}`, query: { q: `${i}` } }));

const undoToasts = () => toastBus.getSnapshot().filter((t) => t.action);

describe("SavedFilterBar 删除后的焦点", () => {
  it("焦点交给下一枚;删的是最后一枚时交给上一枚", async () => {
    view = await mount(<SavedFilterBar items={make(3)} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f1-remove"));
    await settle();
    expect(document.activeElement).toBe(byTestId(view.host, "sf-chip-f2-body"));
    await click(byTestId(view.host, "sf-chip-f2-remove"));
    await settle();
    expect(document.activeElement).toBe(byTestId(view.host, "sf-chip-f0-body"));
  });

  it("可见区最后一枚被删:溢出里的第一枚补位并接过焦点", async () => {
    view = await mount(<SavedFilterBar items={make(4)} visibleCount={2} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f1-remove"));
    await settle();
    expect(document.activeElement).toBe(byTestId(view.host, "sf-chip-f2-body"));
  });

  it("删光胶囊:焦点落到条上的第一个动作", async () => {
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onRemove={vi.fn()} onSave={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle();
    expect(document.activeElement).toBe(byTestId(view.host, "sf-save"));
  });

  it("浮层里删除:焦点交给浮层里的相邻胶囊;浮层删空后落到条上的第一个动作", async () => {
    view = await mount(<SavedFilterBar items={make(4)} visibleCount={2} onApply={vi.fn()} onRemove={vi.fn()} onSave={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-more"));
    await settle();
    await click(byTestId(document.body, "sf-chip-f3-remove"));
    await settle();
    expect(document.activeElement).toBe(byTestId(document.body, "sf-chip-f2-body"));
    await click(byTestId(document.body, "sf-chip-f2-remove"));
    // 浮层里最后一枚先收起,随后整个「+N」卸载。
    await settle(300);
    expect(view.host.querySelector("[data-test-id='sf-more']")).toBeNull();
    expect(document.activeElement).toBe(byTestId(view.host, "sf-save"));
  });

  it("行内放置同样移交焦点", async () => {
    view = await mount(
      <div>
        <button type="button">搜索</button>
        <SavedFilterBar placement="inline" items={make(2)} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />
      </div>,
    );
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle();
    expect(document.activeElement).toBe(byTestId(view.host, "sf-chip-f1-body"));
  });
});

describe("SavedFilterBar 撤销提示的生命周期", () => {
  const bar = (scope: string) => <SavedFilterBar items={make(2)} scope={scope} onApply={vi.fn()} onRemove={vi.fn()} onRestore={vi.fn()} testId="sf" />;

  it("scope 变化(换账号 / 视图)时撤掉上一范围的撤销提示", async () => {
    view = await mount(bar("a:orders"));
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle();
    expect(undoToasts()).toHaveLength(1);
    await view.rerender(bar("a:orders"));
    expect(undoToasts()).toHaveLength(1);
    await view.rerender(bar("b:orders"));
    expect(undoToasts()).toHaveLength(0);
  });

  it("条卸载时撤掉撤销提示", async () => {
    view = await mount(bar("a:orders"));
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle();
    expect(undoToasts()).toHaveLength(1);
    await view.unmount();
    view = null;
    expect(undoToasts()).toHaveLength(0);
  });
});

async function openSaveDialog(host: HTMLElement) {
  await click(byTestId(host, "sf-save"));
  await settle();
  return byTestId(document.body, "sf-dialog-name") as HTMLInputElement;
}

async function submit(field: HTMLInputElement, name: string) {
  await fill(field, name);
  await act(async () => {
    field.form?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await settle();
}

describe("SavedFilterBar 名称上限与保存失败提示", () => {
  it("nameMaxLength 设输入上限并截断预填名称;缺省 30", async () => {
    const long = "甲".repeat(40);
    view = await mount(<SavedFilterBar items={[]} onApply={vi.fn()} onSave={vi.fn()} defaultSaveName={long} nameMaxLength={12} testId="sf" />);
    const field = await openSaveDialog(view.host);
    expect(field.maxLength).toBe(12);
    expect(field.value).toBe("甲".repeat(12));
    await view.unmount();
    view = await mount(<SavedFilterBar items={[]} onApply={vi.fn()} onSave={vi.fn()} defaultSaveName={long} testId="sf" />);
    const fallback = await openSaveDialog(view.host);
    expect(fallback.maxLength).toBe(30);
    expect(fallback.value).toBe("甲".repeat(30));
  });

  it("saveErrorMessage 按拒绝原因给提示;返回 undefined 时用目录文案,只提示一次", async () => {
    const limit = new Error("limit");
    let next: Error = limit;
    const saveErrorMessage = (error: unknown) => (error === limit ? "最多保存 20 个" : undefined);
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onSave={() => Promise.reject(next)} saveErrorMessage={saveErrorMessage} testId="sf" />);
    await submit(await openSaveDialog(view.host), "新的");
    expect(toastBus.getSnapshot().map((t) => `${t.variant}:${t.message}`)).toEqual(["error:最多保存 20 个"]);
    expect(view.host.querySelector("[aria-busy='true']")).toBeNull();
    toastBus.clear();
    next = new Error("500");
    await submit(await openSaveDialog(view.host), "另一个");
    expect(toastBus.getSnapshot().map((t) => `${t.variant}:${t.message}`)).toEqual(["error:保存失败，已还原"]);
  });
});
