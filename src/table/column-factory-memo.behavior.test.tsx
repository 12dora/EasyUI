// @vitest-environment happy-dom
/**
 * 用户风险:宿主常在每次渲染里重建列(没包 `useMemo`)。列工厂每次都给 antd 新的 `filteredValue` 数组与新的
 * 下拉 / 图标,antd 就把漏斗里还没提交的勾选重置掉,打开的漏斗闪一下或白勾;表头检索框没有可访问名称,读屏只读「编辑框」。
 * 验证:参数与查询切片不变时四个工厂交回同一份表头部件,切片变了才重建;真实 antd Table 里列每次重建,
 * 已勾未提交的漏斗保持打开、勾选不丢;检索框有 `aria-label`(占位文字优先,否则通用「搜索」)。
 */
import { Table } from "antd";
import type { ColumnType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import { act, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { dateRangeColumn } from "./date-range-column";
import { entityColumn } from "./entity-column";
import { filterColumn, searchColumn, type HeaderFilterOption, type TableHeaderLabels } from "./table-columns";
import { parseTableQuery, tableListParams, tableQueryOf, type TableQueryConfig } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

interface Owner {
  id: string;
  name: string;
}

const CONFIG: TableQueryConfig = { keys: ["q", "status", "owner_id", "from", "to"], dateKeys: ["from", "to"] };
const COLUMN: ColumnType<Row> = { title: "名称", dataIndex: "name" };
const LABELS: TableHeaderLabels = { search: "Search", reset: "Reset", filter: "Filter" };
const OPTIONS: HeaderFilterOption[] = [
  { text: "Active", value: "active" },
  { text: "Closed", value: "closed" },
];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function query(raw: string) {
  return parseTableQuery(raw, CONFIG);
}

/** 每次调用都是新的内联参数对象 / 数组(模拟宿主在渲染里重建列),取值相同。 */
function filterOf(raw: string, options: readonly HeaderFilterOption[] = OPTIONS) {
  return filterColumn<Row>(COLUMN, { param: "status", query: query(raw), options: options.map((option) => ({ ...option })), labels: LABELS, testId: "status" });
}

/** 宿主刷新后的选项:文案改了、多出一项。 */
const REFRESHED: HeaderFilterOption[] = [
  { text: "Active (12)", value: "active" },
  { text: "Closed (3)", value: "closed" },
  { text: "Archived", value: "archived" },
];

function searchOf(raw: string, placeholder?: string) {
  return searchColumn<Row>(COLUMN, { param: "q", query: query(raw), labels: { ...LABELS }, placeholder, testId: "q" });
}

const HEADER_PARTS = ["filteredValue", "filterDropdown", "filterIcon"] as const;

function expectSameParts(a: ColumnType<Row>, b: ColumnType<Row>): void {
  for (const part of HEADER_PARTS) expect(b[part]).toBe(a[part]);
}

describe("column factories reuse header parts", () => {
  it("filterColumn / searchColumn: equal params → same parts; a changed slice rebuilds", () => {
    expectSameParts(filterOf("status=active"), filterOf("status=active"));
    expect(filterOf("status=closed").filteredValue).not.toBe(filterOf("status=active").filteredValue);
    // antd 收集原生筛选时 `.map(String)`:结果与缓存的受控值是同一个数组。
    const applied = filterOf("status=active").filteredValue!;
    expect(applied.map(String)).toBe(applied);
    expect(applied.map((value) => `${String(value)}!`)).toEqual(["active!"]);
    expectSameParts(searchOf("q=fire"), searchOf("q=fire"));
    expect(searchOf("q=water").filterDropdown).not.toBe(searchOf("q=fire").filterDropdown);
  });

  it("two tables on the same default slot keep their own parts", () => {
    const active = filterOf("status=active");
    const closed = filterOf("status=closed");
    // 交替渲染两张表:各自命中自己的那一份,不互相挤掉。
    expectSameParts(active, filterOf("status=active"));
    expectSameParts(closed, filterOf("status=closed"));
    expectSameParts(active, filterOf("status=active"));
  });

  it("searchColumn facet: a stable controller with a new query state rebuilds", () => {
    const state = query("");
    const controller = { ...tableQueryOf(state, tableListParams(state), () => undefined, CONFIG) };
    const facet = { param: "status", label: "Status", options: [{ value: "", label: "All" }, { value: "active", label: "Active" }], table: controller };
    const searchWithFacet = () => searchColumn<Row>(COLUMN, { param: "q", query: controller.query, labels: LABELS, facet, testId: "q-facet" });
    const before = searchWithFacet();
    expectSameParts(before, searchWithFacet());
    // 宿主沿用同一个控制器对象,只换了它暴露的查询状态(分面切到 active)。
    controller.query = query("status=active");
    const after = searchWithFacet();
    expect(after.filterIcon).not.toBe(before.filterIcon);
    expect((after as { searchFacet?: { value: string } }).searchFacet?.value).toBe("active");
  });

  it("entityColumn / dateRangeColumn: same picker callbacks / table → same parts", () => {
    const load = vi.fn(async (): Promise<Owner[]> => []);
    const resolveLabels = vi.fn(async (): Promise<Owner[]> => []);
    const getLabel = (owner: Owner) => owner.name;
    const entityOf = (raw: string) => entityColumn<Row, Owner>(COLUMN, { param: "owner_id", query: query(raw), load, resolveLabels, getLabel, testId: "owner" });
    expectSameParts(entityOf("owner_id=u1"), entityOf("owner_id=u1"));
    expect(entityOf("owner_id=u2").filteredValue).toEqual(["u2"]);

    const state = query("from=2026-09-01");
    const table = tableQueryOf(state, tableListParams(state), () => undefined, CONFIG);
    const rangeOf = () => dateRangeColumn<Row>(COLUMN, { fromKey: "from", toKey: "to", table, testId: "range" });
    expectSameParts(rangeOf(), rangeOf());
  });
});

/** rc-trigger 在 mousedown 判断「外部点击」,菜单在 click 时切换勾选。 */
async function press(element: Element) {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

function funnel(): HTMLElement | null {
  const popup = document.body.querySelector<HTMLElement>(".ant-table-filter-dropdown")?.closest<HTMLElement>(".ant-dropdown");
  // happy-dom 里离场动画走不完:处在 leave 阶段即视为已关闭。
  if (!popup || popup.classList.contains("ant-dropdown-hidden") || popup.className.includes("-leave")) return null;
  return popup;
}

/** 宿主没包 useMemo:每次渲染都重建列(`applied` = 已生效的筛选,查询串写法)。 */
function HostTable({ tick, applied = "", options = OPTIONS }: { tick: number; applied?: string; options?: readonly HeaderFilterOption[] }) {
  return <Table<Row> rowKey="id" columns={[filterOf(applied, options)]} dataSource={[{ id: `r${tick}`, name: "甲" }]} pagination={false} />;
}

describe("funnel survives a host that rebuilds columns every render", () => {
  it("keeps the funnel open with its unsubmitted ticks", async () => {
    view = await mount(<HostTable tick={0} />);
    await press(view.host.querySelector(".ant-table-filter-trigger")!);
    const open = funnel();
    expect(open).not.toBeNull();
    await press(open!.querySelector(".ant-dropdown-menu-item")!);
    expect(open!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(1);

    await view.rerender(<HostTable tick={1} />);
    await settle(50);
    expect(funnel()).not.toBeNull();
    expect(funnel()!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(1);
  });

  it("keeps unsubmitted ticks on top of a non-empty applied selection", async () => {
    // antd 对原生筛选的受控值 `.map(String)`:引用一变,打开的漏斗就把草稿重置成已生效的选择。
    view = await mount(<HostTable tick={0} applied="status=active" />);
    await press(view.host.querySelector(".ant-table-filter-trigger")!);
    const open = funnel();
    expect(open).not.toBeNull();
    expect(open!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(1);
    await press(open!.querySelectorAll(".ant-dropdown-menu-item")[1]!);
    expect(open!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(2);

    await view.rerender(<HostTable tick={1} applied="status=active" />);
    await settle(50);
    expect(funnel()).not.toBeNull();
    expect(funnel()!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(2);
  });

  it("keeps unsubmitted ticks when the host refreshes the options while the funnel is open", async () => {
    expect(filterOf("status=active", REFRESHED).filteredValue).toBe(filterOf("status=active").filteredValue);
    view = await mount(<HostTable tick={0} applied="status=active" />);
    await press(view.host.querySelector(".ant-table-filter-trigger")!);
    const open = funnel();
    expect(open).not.toBeNull();
    await press(open!.querySelectorAll(".ant-dropdown-menu-item")[1]!);
    expect(open!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(2);

    await view.rerender(<HostTable tick={1} applied="status=active" options={REFRESHED} />);
    await settle(50);
    expect(funnel()).not.toBeNull();
    expect(funnel()!.querySelectorAll(".ant-dropdown-menu-item")).toHaveLength(3);
    expect(funnel()!.querySelectorAll(".ant-checkbox-checked")).toHaveLength(2);
  });
});

function dropdownProps(): FilterDropdownProps {
  return {
    prefixCls: "ant-table-filter-dropdown",
    setSelectedKeys: vi.fn(),
    selectedKeys: [],
    confirm: vi.fn(),
    clearFilters: vi.fn(),
    filters: [],
    visible: true,
    close: vi.fn(),
  } as unknown as FilterDropdownProps;
}

async function searchInput(column: ColumnType<Row>): Promise<HTMLInputElement> {
  const render = column.filterDropdown as (props: FilterDropdownProps) => ReactNode;
  view = await mount(<>{render(dropdownProps())}</>);
  const input = view.host.querySelector<HTMLInputElement>("[data-test-id='q-input'], input");
  if (!input) throw new Error("missing header search input");
  return input;
}

describe("header search input accessible name", () => {
  it("uses the placeholder when given", async () => {
    expect((await searchInput(searchOf("", "Name or code"))).getAttribute("aria-label")).toBe("Name or code");
  });

  it("falls back to the generic search label", async () => {
    expect((await searchInput(searchOf(""))).getAttribute("aria-label")).toBe("Search");
  });
});
