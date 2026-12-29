// @vitest-environment happy-dom
/** 用户风险:已保存筛选串到别的账号;溢出项点不到;当前项看不出生效;存储坏掉整页崩。 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, useState } from "react";

import { byTestId, click, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { UiLocaleProvider } from "../ui-locale";
import { SavedFilterBar, splitVisible } from "./saved-filters";
import { SAVED_FILTER_BAR_LABEL_CATALOG } from "./saved-filters-labels";
import { localSavedFilterStorage, savedFilterStorageKey, useSavedFilters, type SavedFilter, type SavedFilterStorage, type SavedFiltersApi } from "./saved-filters-store";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});
beforeEach(() => localStorage.clear());

const make = (n: number): SavedFilter<{ q: string }>[] => Array.from({ length: n }, (_, i) => ({ id: `f${i}`, label: `筛选${i}`, query: { q: `${i}` } }));

describe("SavedFilterBar", () => {
  it("当前项为 action 选中态,点击胶囊回调该条目", async () => {
    const onApply = vi.fn();
    view = await mount(<SavedFilterBar items={make(2)} activeId="f1" onApply={onApply} testId="sf" />);
    const active = byTestId(view.host, "sf-chip-f1");
    expect(byTestId(view.host, "sf-chip-f1-body").getAttribute("aria-pressed")).toBe("true");
    expect(active.className).toContain("bg-action-soft");
    expect(byTestId(view.host, "sf-chip-f0-body").getAttribute("aria-pressed")).toBe("false");
    await click(byTestId(view.host, "sf-chip-f0-body"));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "f0" }));
    expect(byTestId(view.host, "sf").getAttribute("aria-label")).toBe("已保存的搜索");
    expect(byTestId(view.host, "sf").getAttribute("data-placement")).toBe("row");
  });

  it("缺省 visibleCount=4:其余进 +N,浮层里的胶囊同样可应用 / 删除,打开后焦点落到第一枚", async () => {
    const onApply = vi.fn();
    const onRemove = vi.fn();
    view = await mount(<SavedFilterBar items={make(6)} onApply={onApply} onRemove={onRemove} testId="sf" />);
    const more = byTestId(view.host, "sf-more");
    expect(more.textContent).toBe("+2");
    expect(view.host.querySelectorAll("[data-part='removable-pill']")).toHaveLength(4);
    await click(more);
    await settle();
    expect(more.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(byTestId(document.body, "sf-chip-f4-body"));
    await click(byTestId(document.body, "sf-chip-f5-body"));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "f5" }));
    expect(document.querySelector("[data-test-id='sf-more-panel']")).toBeNull();
    await click(more);
    await settle();
    await click(byTestId(document.body, "sf-chip-f5-remove"));
    await settle();
    expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ id: "f5" }));
  });

  it("胶囊 × 删除该条目,读屏名带名称;胶囊文字走 TruncatedText 且限宽", async () => {
    const onRemove = vi.fn();
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onRemove={onRemove} testId="sf" />);
    const label = byTestId(view.host, "sf-chip-f0-label");
    expect(label.className).toContain("truncate");
    expect(label.className).toContain("max-w-40");
    const remove = byTestId(view.host, "sf-chip-f0-remove");
    expect(remove.getAttribute("aria-label")).toBe("删除：筛选0");
    await click(remove);
    expect(onRemove).toHaveBeenCalledWith(expect.objectContaining({ id: "f0" }));
    // 胶囊先收起再移除。
    await settle(300);
    expect(view.host.querySelector("[data-test-id='sf-chip-f0']")).toBeNull();
  });

  it("不超出时无 +N;无条目且无保存动作时不渲染", async () => {
    view = await mount(<div data-test-id="wrap"><SavedFilterBar items={[]} onApply={vi.fn()} /></div>);
    expect(byTestId(view.host, "wrap").childElementCount).toBe(0);
    await view.unmount();
    view = await mount(<SavedFilterBar items={make(3)} onApply={vi.fn()} testId="sf" />);
    expect(view.host.querySelector("[data-part='saved-filter-more']")).toBeNull();
  });

  it("英文目录与中文键集一致", async () => {
    expect(Object.keys(SAVED_FILTER_BAR_LABEL_CATALOG.en).sort()).toEqual(Object.keys(SAVED_FILTER_BAR_LABEL_CATALOG["zh-CN"]).sort());
    view = await mount(<UiLocaleProvider locale="en"><SavedFilterBar items={make(1)} onApply={vi.fn()} testId="sf" /></UiLocaleProvider>);
    expect(byTestId(view.host, "sf").getAttribute("aria-label")).toBe("Saved searches");
  });
});

let api: SavedFiltersApi<{ q: string }> | null = null;
function Probe({ accountId, storage }: { accountId: string | null; storage?: SavedFilterStorage }) {
  api = useSavedFilters<{ q: string }>({ accountId, viewId: "orders", storage, createId: () => `id-${accountId}` });
  return <span data-test-id="count">{api.items.map((i) => i.label).join(",")}</span>;
}
function Switcher() {
  const [account, setAccount] = useState("a");
  return (
    <>
      <button type="button" data-test-id="switch" onClick={() => setAccount("b")} />
      <Probe accountId={account} />
    </>
  );
}

describe("SavedFilterBar 当前项与语言", () => {
  it("当前项落在溢出里时换进可见区,+N 数不变", async () => {
    view = await mount(<SavedFilterBar items={make(8)} activeId="f7" visibleCount={6} onApply={vi.fn()} testId="sf" />);
    expect(byTestId(view.host, "sf-chip-f7-body").getAttribute("aria-pressed")).toBe("true");
    expect(view.host.querySelector("[data-test-id='sf-chip-f5']")).toBeNull();
    expect(byTestId(view.host, "sf-more").textContent).toBe("+2");
    expect(splitVisible(make(8), "f7", 6).hidden.map((i) => i.id)).toEqual(["f5", "f6"]);
  });

  it("locale prop 直接切英文(不依赖 Provider)", async () => {
    view = await mount(<SavedFilterBar items={make(1)} onApply={vi.fn()} onRemove={vi.fn()} locale="en" testId="sf" />);
    expect(byTestId(view.host, "sf").getAttribute("aria-label")).toBe("Saved searches");
    expect(byTestId(view.host, "sf-chip-f0-remove").getAttribute("aria-label")).toBe("Remove 筛选0");
  });
});

describe("useSavedFilters", () => {
  it("保存 / 重命名 / 删除写入按账号 + 视图隔离的键", async () => {
    view = await mount(<Switcher />);
    await act(async () => { api?.save(" 本月待办 ", { q: "x" }); });
    expect(byTestId(view.host, "count").textContent).toBe("本月待办");
    await act(async () => { api?.rename("id-a", "待办"); });
    expect(JSON.parse(localStorage.getItem(savedFilterStorageKey("a", "orders")) ?? "[]")[0].label).toBe("待办");
    expect(api?.scope).toBe(savedFilterStorageKey("a", "orders"));
    await click(byTestId(view.host, "switch"));
    expect(byTestId(view.host, "count").textContent).toBe("");
    expect(api?.scope).toBe(savedFilterStorageKey("b", "orders"));
    await view.unmount();
    view = await mount(<Probe accountId="a" />);
    await settle();
    await act(async () => { api?.remove("id-a"); });
    expect(localSavedFilterStorage.load(savedFilterStorageKey("a", "orders"))).toEqual([]);
  });

  it("换账号同一次渲染即换列表,不闪出上一账号条目;内联适配器不死循环", async () => {
    localStorage.setItem(savedFilterStorageKey("a", "orders"), JSON.stringify([{ id: "1", label: "甲", query: {} }]));
    const seen: string[] = [];
    function Spy({ accountId }: { accountId: string }) {
      const { items } = useSavedFilters({ accountId, viewId: "orders", storage: { load: localSavedFilterStorage.load, save: localSavedFilterStorage.save } });
      seen.push(`${accountId}:${items.map((i) => i.label).join(",")}`);
      return null;
    }
    view = await mount(<Spy accountId="a" />);
    await view.rerender(<Spy accountId="b" />);
    await settle();
    expect(seen).not.toContain("b:甲");
    expect(seen.length).toBeLessThan(10);
  });

  it("restore 放回原位置,已存在时不重复插入", async () => {
    localStorage.setItem(savedFilterStorageKey("a", "orders"), JSON.stringify(make(3)));
    view = await mount(<Probe accountId="a" />);
    await settle();
    const removed = api?.items[1];
    if (!removed) throw new Error("missing item");
    await act(async () => { api?.remove(removed.id); });
    await act(async () => { api?.restore(removed, 1); });
    await act(async () => { api?.restore(removed, 0); });
    expect(byTestId(view.host, "count").textContent).toBe("筛选0,筛选1,筛选2");
  });

  it("存储损坏 / 抛错时当作空列表,不抛出", () => {
    localStorage.setItem(savedFilterStorageKey("a", "v"), "{not json");
    expect(localSavedFilterStorage.load(savedFilterStorageKey("a", "v"))).toEqual([]);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    expect(() => localSavedFilterStorage.save("k", [])).not.toThrow();
    spy.mockRestore();
  });

  it("注入的存储适配器被调用;无账号时不读不写", async () => {
    const storage: SavedFilterStorage = { load: vi.fn(() => [{ id: "s", label: "服务端", query: { q: "" } }]), save: vi.fn() };
    view = await mount(<Probe accountId="a" storage={storage} />);
    await settle();
    expect(byTestId(view.host, "count").textContent).toBe("服务端");
    await view.unmount();
    const idle: SavedFilterStorage = { load: vi.fn(() => []), save: vi.fn() };
    view = await mount(<Probe accountId={null} storage={idle} />);
    expect(api?.scope).toBeUndefined();
    await act(async () => { api?.save("x", { q: "" }); });
    expect(idle.load).not.toHaveBeenCalled();
    expect(idle.save).not.toHaveBeenCalled();
  });
});
