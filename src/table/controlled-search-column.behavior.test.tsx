// @vitest-environment happy-dom
/**
 * 用户风险:滑窗里服务端分页的 `DensityTable` 没有 `TableQuery`,`searchColumn` 用不上、
 * `clientSearchColumn` 只在内存里筛,只好把 `SearchInput` 摆在表格上方,与「检索在表头」的规矩不一致。
 * `controlledSearchColumn` 要保证:同一个表头漏斗;值由宿主给(受控 `filteredValue`、图标高亮、命中高亮);
 * 「搜索」/ 回车 / 「重置」只经 `onSearch` 交回宿主(去掉首尾空白、重置给空串),漏斗收起,
 * 不走 antd 的 `setSelectedKeys` / `confirm`(否则 `onChange` 会再报一次这一列);手机卡片检索框提交同样交给 `onSearch`。
 */
import type { ColumnType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { ClientTable } from "./client-table";
import * as tableEntry from "./index";
import { controlledSearchColumn, type TableHeaderLabels } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: TableHeaderLabels = { search: "Search", reset: "Reset", filter: "Filter" };
const COLUMN: ColumnType<{ name: string }> = { title: "Name", dataIndex: "name" };

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function show(node: ReactNode) {
  if (view) await view.rerender(<>{node}</>);
  else view = await mount(<>{node}</>);
  return view;
}

function dropdownProps(overrides: Partial<FilterDropdownProps> = {}): FilterDropdownProps {
  return {
    prefixCls: "ant-table-filter-dropdown",
    setSelectedKeys: vi.fn(),
    selectedKeys: [],
    confirm: vi.fn(),
    clearFilters: vi.fn(),
    filters: [],
    visible: true,
    close: vi.fn(),
    ...overrides,
  } as unknown as FilterDropdownProps;
}

async function openDropdown(column: ColumnType<{ name: string }>, props: FilterDropdownProps) {
  const render = column.filterDropdown as (props: FilterDropdownProps) => ReactNode;
  return show(render(props));
}

describe("controlledSearchColumn", () => {
  it("binds the column key and echoes the host value as filteredValue", () => {
    const onSearch = vi.fn();
    const column = controlledSearchColumn(COLUMN, { param: "q", value: "fire", onSearch, labels: LABELS });
    expect(column.key).toBe("q");
    expect(column.filteredValue).toEqual(["fire"]);
    expect(column.dataIndex).toBe("name");
    expect(controlledSearchColumn(COLUMN, { param: "q", value: "  ", onSearch }).filteredValue).toBeNull();
  });

  it("hands the trimmed keyword to onSearch on the button and on Enter, without antd's confirm", async () => {
    const onSearch = vi.fn();
    const column = controlledSearchColumn(COLUMN, { param: "q", value: "", onSearch, labels: LABELS, placeholder: "Search items", testId: "items-search" });
    const props = dropdownProps();
    const mounted = await openDropdown(column, props);
    const input = byTestId(mounted.host, "items-search-input") as HTMLInputElement;
    expect(input.placeholder).toBe("Search items");
    await fill(input, "  fire  ");
    await click(byTestId(mounted.host, "items-search-submit"));
    expect(onSearch).toHaveBeenLastCalledWith("fire");
    expect(props.close).toHaveBeenCalled();
    expect(props.confirm).not.toHaveBeenCalled();
    expect(props.setSelectedKeys).not.toHaveBeenCalled();

    await fill(input, "water");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(onSearch).toHaveBeenLastCalledWith("water");
  });

  it("resets through onSearch with an empty string", async () => {
    const onSearch = vi.fn();
    const column = controlledSearchColumn(COLUMN, { param: "q", value: "fire", onSearch, labels: LABELS, testId: "items-search" });
    const props = dropdownProps({ selectedKeys: ["fire"] });
    const mounted = await openDropdown(column, props);
    await click(byTestId(mounted.host, "items-search-reset"));
    expect(onSearch).toHaveBeenLastCalledWith("");
    expect(props.clearFilters).not.toHaveBeenCalled();
    expect(props.confirm).not.toHaveBeenCalled();
    expect((byTestId(mounted.host, "items-search-input") as HTMLInputElement).value).toBe("");
  });

  it("lights the icon while the host value is set", async () => {
    const column = controlledSearchColumn(COLUMN, { param: "q", value: "fire", onSearch: vi.fn(), labels: LABELS, testId: "items-search" });
    const icon = column.filterIcon as (filtered: boolean) => ReactNode;
    const mounted = await show(icon(false));
    expect(byTestId(mounted.host, "items-search-icon").getAttribute("data-active")).toBe("true");
  });

  it("calls the latest onSearch after the host swaps the callback", async () => {
    const first = vi.fn();
    const second = vi.fn();
    controlledSearchColumn(COLUMN, { param: "q", value: "", onSearch: first, testId: "items-search" });
    const column = controlledSearchColumn(COLUMN, { param: "q", value: "", onSearch: second, testId: "items-search" });
    const mounted = await openDropdown(column, dropdownProps());
    await fill(byTestId(mounted.host, "items-search-input") as HTMLInputElement, "x");
    await click(byTestId(mounted.host, "items-search-submit"));
    expect(second).toHaveBeenCalledWith("x");
    expect(first).not.toHaveBeenCalled();
  });

  it("submits the phone card search box to onSearch, not to the table's filter handler", async () => {
    const real = Object.getOwnPropertyDescriptor(window, "matchMedia");
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({
        matches: query === PHONE_MEDIA_QUERY,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }),
    });
    try {
      const onSearch = vi.fn();
      const onFilters = vi.fn();
      const columns = [controlledSearchColumn<{ id: string; name: string }>({ title: "Name", dataIndex: "name" }, { param: "q", value: "", onSearch })];
      const mounted = await show(<ClientTable<{ id: string; name: string }> testId="list" rowKey="id" columns={columns} rows={[{ id: "a", name: "fire" }]} onFilters={onFilters} />);
      const input = byTestId(mounted.host, "list-cards-search-q") as HTMLInputElement;
      await fill(input, "  fire ");
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      expect(onSearch).toHaveBeenCalledWith("fire");
      expect(onFilters).not.toHaveBeenCalled();
    } finally {
      if (real) Object.defineProperty(window, "matchMedia", real);
      else Reflect.deleteProperty(window, "matchMedia");
    }
  });

  it("is exported from the ./table entry", () => {
    expect(typeof tableEntry.controlledSearchColumn).toBe("function");
  });
});
