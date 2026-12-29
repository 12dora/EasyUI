// @vitest-environment happy-dom
/**
 * 用户风险:保存搜索时把高级条件展开着,应用回来却是收起的,看不见生效的条件。
 * 钉住:`save(label, query, { collapsed })` 记录收起状态并持久化,读回时保留;损坏的 collapsed 只丢该字段、保留整条;
 * 宿主把 `item.collapsed` 写回受控的 `FilterBar collapsed`。
 */
import { act, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { FilterBar } from "./filter-bar";
import { localSavedFilterStorage, savedFilterStorageKey, useSavedFilters, type SavedFilter, type SavedFiltersApi } from "./saved-filters-store";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
  localStorage.clear();
});

type Query = { q: string };
let api: SavedFiltersApi<Query> | null = null;

function Page() {
  api = useSavedFilters<Query>({ accountId: "u1", viewId: "orders", createId: () => "s1" });
  const [collapsed, setCollapsed] = useState(true);
  const apply = (item: SavedFilter<Query>) => setCollapsed(item.collapsed ?? true);
  return (
    <>
      {api.items.map((item) => (
        <button key={item.id} type="button" data-test-id={`apply-${item.id}`} onClick={() => apply(item)}>
          {item.label}
        </button>
      ))}
      <FilterBar collapsible visibleCount={1} collapsed={collapsed} onCollapsedChange={setCollapsed} testId="fb">
        <input key="a" aria-label="a" />
        <input key="b" aria-label="b" />
      </FilterBar>
    </>
  );
}

describe("SavedFilter.collapsed", () => {
  it("save records the collapsed state, persists it, and applying restores it", async () => {
    view = await mount(<Page />);
    await click(byTestId(view.host, "fb-toggle"));
    expect(byTestId(view.host, "fb-more").dataset.open).toBe("true");
    await act(async () => {
      api?.save("高级条件", { q: "x" }, { collapsed: false });
    });
    const stored = JSON.parse(localStorage.getItem(savedFilterStorageKey("u1", "orders")) ?? "[]") as SavedFilter[];
    expect(stored[0]).toMatchObject({ id: "s1", collapsed: false });
    await click(byTestId(view.host, "fb-toggle"));
    expect(byTestId(view.host, "fb-more").dataset.open).toBe("false");
    await click(byTestId(view.host, "apply-s1"));
    expect(byTestId(view.host, "fb-more").dataset.open).toBe("true");
  });

  it("save without view state leaves collapsed undefined (old entries apply as collapsed)", async () => {
    view = await mount(<Page />);
    const holder: { item?: SavedFilter<Query> } = {};
    await act(async () => {
      holder.item = api?.save("仅条件", { q: "y" });
    });
    expect(holder.item?.id).toBe("s1");
    expect(holder.item ? "collapsed" in holder.item : true).toBe(false);
  });

  it("a non-boolean collapsed field is dropped, the entry is kept", () => {
    localStorage.setItem("k", JSON.stringify([{ id: "a", label: "A", query: {}, collapsed: "yes" }, { id: "b", label: "B", query: {}, collapsed: true }]));
    const loaded = localSavedFilterStorage.load("k");
    expect(loaded.map((entry) => entry.id)).toEqual(["a", "b"]);
    expect("collapsed" in loaded[0]).toBe(false);
    expect(loaded[1].collapsed).toBe(true);
  });
});
