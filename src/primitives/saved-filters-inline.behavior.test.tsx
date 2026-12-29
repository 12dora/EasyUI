// @vitest-environment happy-dom
/**
 * 用户风险:保存要钻进菜单才找得到;服务端失败后界面停在错的状态;删错了没法撤销;
 * 并入动作行后分隔线落到行首 / 来回闪;加载失败整行空白看不出原因。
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

async function submitName(name: string) {
  const field = byTestId(document.body, "sf-dialog-name") as HTMLInputElement;
  await fill(field, name);
  const form = field.form;
  if (!form) throw new Error("name field is not in a form");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await settle();
}

function deferred() {
  let reject: (error: unknown) => void = () => {};
  let resolve: () => void = () => {};
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("SavedFilterBar 保存 / 重命名(条上的直接动作)", () => {
  it("「保存搜索」打开命名框:空名 / 重名就地报错,提交后回调名称", async () => {
    const onSave = vi.fn();
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onSave={onSave} defaultSaveName="本月" testId="sf" />);
    const save = byTestId(view.host, "sf-save");
    expect(save.textContent).toContain("保存搜索");
    await click(save);
    await settle();
    expect((byTestId(document.body, "sf-dialog-name") as HTMLInputElement).value).toBe("本月");
    await submitName("  ");
    expect(document.body.textContent).toContain("请输入名称");
    await submitName("筛选0");
    expect(document.body.textContent).toContain("名称已存在");
    expect(onSave).not.toHaveBeenCalled();
    await submitName(" 待跟进 ");
    expect(onSave).toHaveBeenCalledWith("待跟进");
  });

  it("保存回调返回新条目:临时胶囊(aria-busy)留到该条目进入 items", async () => {
    let resolve: (item: Item) => void = () => {};
    const onSave = vi.fn(() => new Promise<Item>((res) => { resolve = res; }));
    const props = { onApply: vi.fn(), onSave, testId: "sf" };
    view = await mount(<SavedFilterBar items={make(1)} {...props} />);
    await click(byTestId(view.host, "sf-save"));
    await settle();
    await submitName("新的");
    const temp = view.host.querySelector("[aria-busy='true'][data-part='removable-pill']");
    expect(temp?.textContent).toBe("新的");
    await act(async () => resolve({ id: "n", label: "新的", query: { q: "" } }));
    expect(view.host.querySelector("[aria-busy='true'][data-part='removable-pill']")).not.toBeNull();
    await view.rerender(<SavedFilterBar items={[...make(1), { id: "n", label: "新的", query: { q: "" } }]} {...props} />);
    expect(view.host.querySelector("[aria-busy='true'][data-part='removable-pill']")).toBeNull();
    expect(byTestId(view.host, "sf-chip-n").textContent).toBe("新的");
  });

  it("保存后的条目再删除:不会冒出删不掉的临时胶囊", async () => {
    const created: Item = { id: "n", label: "新的", query: { q: "" } };
    const props = { onApply: vi.fn(), onSave: vi.fn(() => Promise.resolve(created)), onRemove: vi.fn(), testId: "sf" };
    view = await mount(<SavedFilterBar items={make(1)} {...props} />);
    await click(byTestId(view.host, "sf-save"));
    await settle();
    await submitName("新的");
    await view.rerender(<SavedFilterBar items={[...make(1), created]} {...props} />);
    await settle();
    await click(byTestId(view.host, "sf-chip-n-remove"));
    await view.rerender(<SavedFilterBar items={make(1)} {...props} />);
    await settle();
    expect(view.host.querySelector("[data-test-id^='sf-chip-pending-']")).toBeNull();
    expect(view.host.querySelector("[aria-busy='true']")).toBeNull();
  });

  it("保存落定后 items 刷新了却没有该 id(被视图过滤):临时胶囊随这次刷新撤掉", async () => {
    const props = { onApply: vi.fn(), onSave: vi.fn(() => Promise.resolve({ id: "hidden", label: "新的", query: { q: "" } })), testId: "sf" };
    view = await mount(<SavedFilterBar items={make(1)} {...props} />);
    await click(byTestId(view.host, "sf-save"));
    await settle();
    await submitName("新的");
    expect(view.host.querySelector("[aria-busy='true'][data-part='removable-pill']")).not.toBeNull();
    await view.rerender(<SavedFilterBar items={make(1)} {...props} />);
    await settle();
    expect(view.host.querySelector("[aria-busy='true'][data-part='removable-pill']")).toBeNull();
  });

  it("保存失败:临时胶囊撤掉并报错", async () => {
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onSave={() => Promise.reject(new Error("500"))} testId="sf" />);
    await click(byTestId(view.host, "sf-save"));
    await settle();
    await submitName("新的");
    expect(view.host.querySelector("[aria-busy='true']")).toBeNull();
    expect(toastBus.getSnapshot().map((t) => `${t.variant}:${t.message}`)).toContain("error:保存失败，已还原");
  });

  it("重命名作用于当前项,乐观改名;被拒绝则还原原名", async () => {
    const pending = deferred();
    const onRename = vi.fn(() => pending.promise);
    view = await mount(<SavedFilterBar items={make(2)} activeId="f1" onApply={vi.fn()} onRename={onRename} testId="sf" />);
    await click(byTestId(view.host, "sf-rename"));
    await settle();
    expect((byTestId(document.body, "sf-dialog-name") as HTMLInputElement).value).toBe("筛选1");
    await submitName("重点");
    expect(onRename).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }), "重点");
    expect(byTestId(view.host, "sf-chip-f1").textContent).toBe("重点");
    await act(async () => pending.reject(new Error("409")));
    await settle();
    expect(byTestId(view.host, "sf-chip-f1").textContent).toBe("筛选1");
    expect(toastBus.getSnapshot().some((t) => t.message === "重命名失败，已还原")).toBe(true);
  });

  it("没有当前项时不显示重命名", async () => {
    view = await mount(<SavedFilterBar items={make(2)} onApply={vi.fn()} onRename={vi.fn()} testId="sf" />);
    expect(view.host.querySelector("[data-test-id='sf-rename']")).toBeNull();
  });
});

describe("SavedFilterBar 删除与撤销", () => {
  it("删除后出撤销提示,撤销按原位置回调 onRestore", async () => {
    const onRestore = vi.fn();
    view = await mount(<SavedFilterBar items={make(3)} onApply={vi.fn()} onRemove={vi.fn()} onRestore={onRestore} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f1-remove"));
    await settle();
    const undo = toastBus.getSnapshot().find((t) => t.action);
    expect(undo?.message).toBe("已删除「筛选1」");
    expect(undo?.action?.label).toBe("撤销");
    await act(async () => undo?.action?.onClick());
    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }), 1);
  });

  it("删除被拒绝:胶囊回来,撤销提示撤掉,报错", async () => {
    const pending = deferred();
    view = await mount(<SavedFilterBar items={make(2)} onApply={vi.fn()} onRemove={() => pending.promise} onRestore={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    // 数据里立即没有了;胶囊只是留在行里收起(inert),不可点。
    const collapse = byTestId(view.host, "sf-chip-f0-collapse");
    expect(collapse.getAttribute("data-open")).toBe("false");
    expect(collapse.hasAttribute("inert")).toBe(true);
    await act(async () => pending.reject(new Error("500")));
    await settle();
    expect(byTestId(view.host, "sf-chip-f0")).toBeTruthy();
    expect(byTestId(view.host, "sf-chip-f0-collapse").getAttribute("data-open")).toBe("true");
    const toasts = toastBus.getSnapshot();
    expect(toasts.some((t) => t.action)).toBe(false);
    expect(toasts.map((t) => t.message)).toContain("删除失败，已还原");
  });

  it("删除请求未落定时点撤销:恢复排在删除之后发出", async () => {
    const pending = deferred();
    const calls: string[] = [];
    const onRemove = vi.fn(() => {
      calls.push("remove");
      return pending.promise.then(() => void calls.push("removed"));
    });
    const onRestore = vi.fn(() => void calls.push("restore"));
    view = await mount(<SavedFilterBar items={make(2)} onApply={vi.fn()} onRemove={onRemove} onRestore={onRestore} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    const undo = toastBus.getSnapshot().find((t) => t.action);
    await act(async () => undo?.action?.onClick());
    await settle();
    expect(onRestore).not.toHaveBeenCalled();
    await act(async () => pending.resolve());
    await settle();
    expect(calls).toEqual(["remove", "removed", "restore"]);
  });

  it("恢复被拒绝:提示「撤销失败」而不是「已还原」", async () => {
    view = await mount(<SavedFilterBar items={make(2)} onApply={vi.fn()} onRemove={vi.fn()} onRestore={() => Promise.reject(new Error("500"))} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle();
    const undo = toastBus.getSnapshot().find((t) => t.action);
    await act(async () => undo?.action?.onClick());
    await settle();
    expect(toastBus.getSnapshot().map((t) => `${t.variant}:${t.message}`)).toContain("error:撤销失败");
  });

  it("没有 onRestore 时不出撤销提示", async () => {
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onRemove={vi.fn()} testId="sf" />);
    await click(byTestId(view.host, "sf-chip-f0-remove"));
    await settle();
    expect(toastBus.getSnapshot()).toHaveLength(0);
  });
});

describe("SavedFilterBar 服务端加载", () => {
  it("loading:骨架 + role=status,组 aria-busy;error:说明 + 重试", async () => {
    const onRetry = vi.fn();
    view = await mount(<SavedFilterBar items={[]} loading onApply={vi.fn()} onSave={vi.fn()} testId="sf" />);
    expect(byTestId(view.host, "sf-loading").getAttribute("role")).toBe("status");
    expect(byTestId(view.host, "sf-loading").getAttribute("aria-label")).toBe("正在加载已保存的搜索");
    expect(byTestId(view.host, "sf").getAttribute("aria-busy")).toBe("true");
    await view.rerender(<SavedFilterBar items={[]} error onRetry={onRetry} onApply={vi.fn()} testId="sf" />);
    expect(byTestId(view.host, "sf-error").textContent).toContain("已保存的搜索加载失败");
    await click(byTestId(view.host, "sf-retry"));
    expect(onRetry).toHaveBeenCalledTimes(1);
    await view.rerender(<SavedFilterBar items={[]} error="无权查看" onApply={vi.fn()} testId="sf" />);
    expect(byTestId(view.host, "sf-error").textContent).toContain("无权查看");
    expect(view.host.querySelector("[data-test-id='sf-retry']")).toBeNull();
  });
});

function rect(top: number, height = 28): DOMRect {
  return { top, bottom: top + height, left: 0, right: 10, width: 10, height, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
}

describe("SavedFilterBar placement=inline", () => {
  it("作为片段并入动作行:display:contents 的组,无重命名,保存在组内", async () => {
    view = await mount(
      <div data-test-id="row" className="flex flex-wrap">
        <button type="button">搜索</button>
        <SavedFilterBar placement="inline" items={make(2)} activeId="f0" onApply={vi.fn()} onSave={vi.fn()} testId="sf" />
      </div>,
    );
    const row = byTestId(view.host, "row");
    const group = byTestId(view.host, "sf");
    expect(group.parentElement).toBe(row);
    expect(group.className).toContain("contents");
    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("data-placement")).toBe("inline");
    expect(byTestId(group, "sf-save")).toBeTruthy();
    expect(byTestId(row, "sf-separator").getAttribute("aria-hidden")).toBe("true");
    expect(row.querySelector("[data-test-id='sf-rename']")).toBeNull();
  });

  it("分隔线与前一个动作、后一枚胶囊同行才可见;折行时只切 invisible,不卸载", async () => {
    let pillTop = 0;
    const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      // 胶囊外有一层收起容器(几何与胶囊一致),分隔线取的是它。
      const part = this.getAttribute("data-part");
      return part === "removable-pill" || part === "collapse-reveal" ? rect(pillTop) : rect(0);
    });
    const tree = (n: number) => (
      <div data-test-id="row">
        <button type="button">搜索</button>
        <SavedFilterBar placement="inline" items={make(n)} onApply={vi.fn()} testId="sf" />
      </div>
    );
    view = await mount(tree(2));
    const separator = byTestId(view.host, "sf-separator");
    expect(separator.className).not.toContain("invisible");
    pillTop = 40;
    await view.rerender(tree(3));
    expect(byTestId(view.host, "sf-separator")).toBe(separator);
    expect(separator.className).toContain("invisible");
    spy.mockRestore();
  });

  it("分隔线在行首(前面没有宿主动作)时不可见", async () => {
    view = await mount(<div><SavedFilterBar placement="inline" items={make(1)} onApply={vi.fn()} testId="sf" /></div>);
    expect(byTestId(view.host, "sf-separator").className).toContain("invisible");
    expect(byTestId(view.host, "sf-separator").hasAttribute("data-collapsed")).toBe(true);
  });

  it("分隔线折到行首:收起不占位(新行不缩进);放回去仍放得下时才重新展开", async () => {
    const tops = { separator: 0, pill: 0 };
    let rowRight = 500;
    const spy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const part = this.getAttribute("data-part");
      if (this.getAttribute("data-test-id") === "row") return { ...rect(0), right: rowRight } as DOMRect;
      if (part === "saved-filter-separator") return rect(tops.separator);
      return part === "removable-pill" || part === "collapse-reveal" ? { ...rect(tops.pill), right: 300 } as DOMRect : rect(0);
    });
    const tree = (n: number) => (
      <div data-test-id="row" style={{ display: "flex", columnGap: "8px" }}>
        <button type="button">搜索</button>
        <SavedFilterBar placement="inline" items={make(n)} onApply={vi.fn()} testId="sf" />
      </div>
    );
    view = await mount(tree(1));
    const separator = byTestId(view.host, "sf-separator");
    expect(separator.hasAttribute("data-collapsed")).toBe(false);
    tops.separator = 40;
    tops.pill = 40;
    await view.rerender(tree(2));
    expect(separator.hasAttribute("data-collapsed")).toBe(true);
    expect(separator.className).toContain("invisible");
    tops.separator = 0;
    tops.pill = 0;
    rowRight = 305;
    await view.rerender(tree(3));
    expect(separator.hasAttribute("data-collapsed")).toBe(true);
    rowRight = 500;
    await view.rerender(tree(4));
    expect(separator.hasAttribute("data-collapsed")).toBe(false);
    expect(separator.className).not.toContain("invisible");
    spy.mockRestore();
  });
});
