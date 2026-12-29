// @vitest-environment happy-dom
/**
 * 用户风险:客户列「名称检索 + 全部 / 集团 / 独立」、产品名称列「检索 + 在用 / 已停用 / 全部」。
 * 分面若不随「搜索」一起提交,用户切了「集团」列表不变;「重置」只清关键词,列表仍被分面收窄;
 * 默认「在用」(表格默认筛选)若被当成筛选,一进页面图标就亮,「我在筛选吗?」读不出来;
 * 手机上没有表头,分面若不进工具条就彻底够不着。
 */
import type { ColumnsType, ColumnType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { searchFacetStateOf, type SearchFacet } from "./search-facet";
import { TableCards } from "./table-cards";
import { searchColumn } from "./table-columns";
import { parseTableQuery, tableListParams, tableQueryOf, type TableQueryConfig, type TableQueryPatch } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const COLUMN: ColumnType<Row> = { title: "客户", dataIndex: "name" };
const GROUP_OPTIONS = [
  { value: "", label: "全部" },
  { value: "group", label: "集团" },
  { value: "single", label: "独立" },
];
const STATUS_OPTIONS = [
  { value: "active", label: "在用" },
  { value: "disabled", label: "已停用" },
  { value: "all", label: "全部" },
];
const CUSTOMER_CONFIG: TableQueryConfig = { keys: ["q", "group_type"] };
const PRODUCT_CONFIG: TableQueryConfig = { keys: ["q", "status"], defaults: { filters: { status: ["active"] } } };
const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
};

let view: MountedView | null = null;
let patches: TableQueryPatch[] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  patches = [];
});

function tableOf(raw: string, config: TableQueryConfig) {
  const state = parseTableQuery(raw, config);
  return tableQueryOf(state, tableListParams(state), (patch) => void patches.push(patch), config);
}

function customerFacet(raw: string): SearchFacet {
  return { param: "group_type", options: GROUP_OPTIONS, label: "客户类型", table: tableOf(raw, CUSTOMER_CONFIG) };
}

function productFacet(raw: string): SearchFacet {
  return { param: "status", options: STATUS_OPTIONS, label: "状态", table: tableOf(raw, PRODUCT_CONFIG) };
}

function columnOf(facet: SearchFacet) {
  return searchColumn<Row>(COLUMN, { param: "q", query: facet.table.query, facet, testId: "name" });
}

async function show(node: ReactNode) {
  if (view) await view.rerender(<>{node}</>);
  else view = await mount(<>{node}</>);
  return view;
}

function dropdownProps(selectedKeys: string[] = []): FilterDropdownProps {
  return {
    prefixCls: "ant-table-filter-dropdown",
    setSelectedKeys: vi.fn(),
    selectedKeys,
    confirm: vi.fn(),
    clearFilters: vi.fn(),
    filters: [],
    visible: true,
    close: vi.fn(),
  } as unknown as FilterDropdownProps;
}

async function openDropdown(column: ColumnType<Row>, props: FilterDropdownProps) {
  return show((column.filterDropdown as (props: FilterDropdownProps) => ReactNode)(props));
}

function optionButton(root: ParentNode, label: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll<HTMLButtonElement>("button")).find((el) => el.textContent === label);
  if (!button) throw new Error(`missing option ${label}`);
  return button;
}

async function iconActive(column: ColumnType<Row>, filtered: boolean): Promise<string | null> {
  const mounted = await show((column.filterIcon as (filtered: boolean) => ReactNode)(filtered));
  return byTestId(mounted.host, "name-icon").getAttribute("data-active");
}

describe("searchFacetStateOf", () => {
  it("基线:defaultValue → 表格默认筛选 → 空;参数缺省时显示基线,选中基线不算筛选", () => {
    const customer = searchFacetStateOf(customerFacet(""));
    expect(customer).toMatchObject({ value: "", baseline: "", active: false });
    expect(searchFacetStateOf(customerFacet("group_type=group"))).toMatchObject({ value: "group", active: true });

    const product = searchFacetStateOf(productFacet(""));
    expect(product).toMatchObject({ value: "active", baseline: "active", active: false });
    expect(searchFacetStateOf(productFacet("status=all")).active).toBe(true);
    expect(searchFacetStateOf({ ...customerFacet(""), defaultValue: "single" })).toMatchObject({ value: "single", active: false });
  });

  it("表格默认值被清掉(列表不按它过滤)时显示「不限」并算作筛选,不显示基线", () => {
    const state = parseTableQuery("", PRODUCT_CONFIG);
    const cleared = { ...state, filters: {} };
    const facet = { ...productFacet(""), table: tableQueryOf(cleared, tableListParams(cleared), () => undefined, PRODUCT_CONFIG) };
    expect(searchFacetStateOf(facet)).toMatchObject({ value: "", baseline: "active", active: true });
  });

  it("开发期报错:带表格默认值的分面放了 \"\" 选项 / defaultValue 与表格默认值不同(每个参数一次)", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const config: TableQueryConfig = { keys: ["kind", "level"], defaults: { filters: { kind: ["a"], level: ["x"] } } };
    const table = tableOf("", config);
    searchFacetStateOf({ param: "kind", options: [{ value: "", label: "全部" }, { value: "a", label: "甲" }], label: "种类", table });
    searchFacetStateOf({ param: "kind", options: [{ value: "", label: "全部" }], label: "种类", table });
    expect(error).toHaveBeenCalledTimes(1);
    expect(String(error.mock.calls[0]?.[0])).toContain("kind");
    searchFacetStateOf({ param: "level", options: [{ value: "x", label: "X" }], label: "级别", defaultValue: "y", table });
    expect(error).toHaveBeenCalledTimes(2);
    expect(String(error.mock.calls[1]?.[0])).toContain("defaultValue");
    searchFacetStateOf(productFacet(""));
    expect(error).toHaveBeenCalledTimes(2);
    error.mockRestore();
  });

  it("写入值:「不限」与只在前端的基线不落参数;等于表格默认值的照写(序列化时省略)", () => {
    const customer = searchFacetStateOf(customerFacet(""));
    expect(customer.valuesOf("")).toEqual([]);
    expect(customer.valuesOf("group")).toEqual(["group"]);
    const product = searchFacetStateOf(productFacet("status=disabled"));
    expect(product.valuesOf("active")).toEqual(["active"]);
    expect(product.valuesOf("all")).toEqual(["all"]);
    expect(searchFacetStateOf({ ...customerFacet(""), defaultValue: "single" }).valuesOf("single")).toEqual([]);
  });
});

describe("searchColumn({ facet }) 表头漏斗", () => {
  it("关键词下面一排分段切换;「搜索」把关键词与分面一次写入,不走 antd 的 confirm", async () => {
    const column = columnOf(customerFacet(""));
    const props = dropdownProps();
    const mounted = await openDropdown(column, props);
    const toggle = byTestId(mounted.host, "name-facet");
    expect(toggle.getAttribute("aria-label")).toBe("客户类型");
    expect(optionButton(toggle, "全部").getAttribute("aria-pressed")).toBe("true");

    await fill(byTestId(mounted.host, "name-input") as HTMLInputElement, " 华东 ");
    await click(optionButton(toggle, "集团"));
    expect(patches).toEqual([]);
    await click(byTestId(mounted.host, "name-submit"));
    expect(patches).toEqual([{ filters: { q: ["华东"], group_type: ["group"] } }]);
    expect(props.close).toHaveBeenCalledTimes(1);
    expect(props.confirm).not.toHaveBeenCalled();
  });

  it("「重置」关键词与分面一起清回基线", async () => {
    const column = columnOf(productFacet("q=泵&status=disabled"));
    const props = dropdownProps(["泵"]);
    const mounted = await openDropdown(column, props);
    expect(optionButton(byTestId(mounted.host, "name-facet"), "已停用").getAttribute("aria-pressed")).toBe("true");
    await click(byTestId(mounted.host, "name-reset"));
    expect(patches).toEqual([{ filters: { q: [], status: ["active"] } }]);
    expect(props.close).toHaveBeenCalledTimes(1);
  });

  it("图标:关键词或非基线分面任一生效即高亮;表格默认的「在用」不亮", async () => {
    expect(await iconActive(columnOf(productFacet("")), false)).toBe("false");
    expect(columnOf(productFacet("")).filtered).toBe(false);
    expect(await iconActive(columnOf(productFacet("status=all")), false)).toBe("true");
    expect(columnOf(productFacet("status=all")).filtered).toBe(true);
    expect(await iconActive(columnOf(customerFacet("q=华东")), true)).toBe("true");
    expect(await iconActive(columnOf(customerFacet("")), false)).toBe("false");
  });

  it("不带分面的检索列行为不变:走 antd 的 setSelectedKeys + confirm,列上没有分面标记", async () => {
    const plain = searchColumn<Row>(COLUMN, { param: "q", query: parseTableQuery("", CUSTOMER_CONFIG), testId: "name" });
    expect(plain.searchFacet).toBeUndefined();
    expect(plain.filtered).toBeUndefined();
    const props = dropdownProps();
    const mounted = await openDropdown(plain, props);
    expect(mounted.host.querySelector("[data-test-id='name-facet']")).toBeNull();
    await fill(byTestId(mounted.host, "name-input") as HTMLInputElement, "泵");
    await click(byTestId(mounted.host, "name-submit"));
    expect(props.setSelectedKeys).toHaveBeenCalledWith(["泵"]);
    expect(props.confirm).toHaveBeenCalledTimes(1);
    expect(patches).toEqual([]);
  });
});

describe("searchColumn({ facet }) 在手机卡片工具条里", () => {
  it("检索框之外同一排分段切换,选中即交出完整筛选 patch", async () => {
    const filters: Record<string, string[]>[] = [];
    const columns: ColumnsType<Row> = [columnOf(productFacet("q=泵"))];
    const mounted = await show(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columns} rows={[{ id: "r1", name: "泵" }]} onFilters={(next) => filters.push(next)} />,
    );
    const toggle = byTestId(mounted.host, "list-cards-facet-status");
    expect(optionButton(toggle, "在用").getAttribute("aria-pressed")).toBe("true");
    await click(optionButton(toggle, "已停用"));
    expect(filters).toEqual([{ q: ["泵"], status: ["disabled"] }]);
  });
});
