// @vitest-environment happy-dom
/**
 * 用户风险:列表按客户筛选是最常见的一步。表头实体筛选如果选中后没写进查询参数,列表不变;
 * 重置不清参数,用户以为看的是全部;URL 只存 id,刷新后漏斗里显示一串 id 或空白,用户不知道
 * 当前筛的是谁;手机上它被当成关键词检索框,用户对着「客户」敲字却按 id 筛。这里逐条守住。
 */
import { Table } from "antd";
import type { ColumnsType, ColumnType } from "antd/es/table";
import type { FilterDropdownProps } from "antd/es/table/interface";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EntityLoad } from "../antd/use-entity-search";
import { byTestId, installReducedMotion, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { entityColumn } from "./entity-column";
import { TableCards } from "./table-cards";
import { searchColumnsOf } from "./table-cards-columns";
import { clientSearchColumn } from "./table-columns";
import { parseTableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  customer: string;
}

interface Customer {
  id: string;
  name: string;
}

const CUSTOMER_1: Customer = { id: "c1", name: "上海华东机电" };
const CUSTOMER_2: Customer = { id: "c2", name: "苏州精工" };
const DEBOUNCE = 20;
const COLUMN: ColumnType<Row> = { title: "客户", dataIndex: "customer" };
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

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function columnOf(raw: string, resolveLabels = vi.fn(async (ids: readonly string[]) => [CUSTOMER_1, CUSTOMER_2].filter((c) => ids.includes(c.id)))) {
  const query = parseTableQuery(raw, { keys: ["customer_id"] });
  const load = vi.fn<EntityLoad<Customer>>(async () => [CUSTOMER_1, CUSTOMER_2]);
  const column = entityColumn<Row, Customer>(COLUMN, {
    param: "customer_id",
    query,
    load,
    getLabel: (c) => c.name,
    resolveLabels,
    debounceMs: DEBOUNCE,
    labels: { placeholder: "搜索客户" },
    testId: "customer",
  });
  return { column, load, resolveLabels };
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

/** A full pointer sequence — rc-trigger decides "outside" on mousedown, rc-select selects on click. */
async function press(element: Element) {
  await act(async () => {
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) {
      element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
    }
  });
  await settle(50);
}

async function openSelect(root: ParentNode) {
  const select = root.querySelector<HTMLElement>(".ant-select");
  if (!select) throw new Error("missing .ant-select");
  await act(async () => {
    select.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
  });
  await settle(DEBOUNCE * 2);
}

function option(title: string): HTMLElement {
  const el = Array.from(document.body.querySelectorAll<HTMLElement>(".ant-select-item-option")).find((o) => o.getAttribute("title") === title);
  if (!el) throw new Error(`missing option ${title}`);
  return el;
}

describe("entityColumn", () => {
  it("列 key = 查询参数,filteredValue 是 URL 里的 id;带 entityFilter 标记,不算关键词检索列", () => {
    const active = columnOf("customer_id=c2").column;
    expect(active.key).toBe("customer_id");
    expect(active.filteredValue).toEqual(["c2"]);
    expect(active.entityFilter).toBeDefined();
    expect(active.dataIndex).toBe("customer");
    expect(columnOf("").column.filteredValue).toBeNull();
    const search = clientSearchColumn<Row>({ title: "名称", dataIndex: "id" }, { param: "q", value: "" });
    expect(searchColumnsOf<Row>([search, active]).map((column) => column.key)).toEqual(["q"]);
  });

  it("表头图标:有值时高亮,读屏名缺省「筛选」", async () => {
    const { column } = columnOf("customer_id=c2");
    const icon = column.filterIcon as (filtered: boolean) => ReactNode;
    let mounted = await show(icon(true));
    expect(byTestId(mounted.host, "customer-icon").getAttribute("data-active")).toBe("true");
    mounted = await show(icon(false));
    expect(byTestId(mounted.host, "customer-icon").getAttribute("data-active")).toBe("false");
  });

  it("选中即生效:setSelectedKeys([id]) + confirm();重置清掉并提交", async () => {
    const { column, load } = columnOf("");
    const props = dropdownProps();
    const mounted = await openDropdown(column, props);
    expect(byTestId(mounted.host, "customer-picker").getAttribute("data-part")).toBe("entity-picker");
    await openSelect(mounted.host);
    expect(load).toHaveBeenCalledWith("", expect.anything());
    await press(option(CUSTOMER_2.name));
    expect(props.setSelectedKeys).toHaveBeenCalledWith(["c2"]);
    expect(props.confirm).toHaveBeenCalledTimes(1);

    await press(byTestId(mounted.host, "customer-reset"));
    expect(props.clearFilters).toHaveBeenCalledTimes(1);
    expect(props.confirm).toHaveBeenCalledTimes(2);
    expect(byTestId(mounted.host, "customer-reset").textContent).toBe("重置");
  });

  it("刷新后 URL 只有 id:按 resolveLabels 取回名字显示在漏斗里,绝不露出 id", async () => {
    let finish: (items: Customer[]) => void = () => undefined;
    const resolveLabels = vi.fn(() => new Promise<Customer[]>((resolve) => (finish = resolve)));
    const { column } = columnOf("customer_id=c2", resolveLabels);
    const mounted = await openDropdown(column, dropdownProps(["c2"]));
    expect(resolveLabels).toHaveBeenCalledWith(["c2"], expect.any(AbortSignal));
    const picker = byTestId(mounted.host, "customer-picker");
    expect(picker.textContent).not.toContain("c2");
    await act(async () => finish([CUSTOMER_2]));
    await settle();
    expect(picker.textContent).toContain(CUSTOMER_2.name);
  });

  it("在真实 antd Table 里:打开漏斗、选中客户 → onChange 报 customer_id=[id],漏斗关上", async () => {
    const onChange = vi.fn();
    const { column } = columnOf("");
    const mounted = await show(<Table<Row> rowKey="id" columns={[column]} dataSource={[]} pagination={false} onChange={onChange} />);
    await press(mounted.host.querySelector(".ant-table-filter-trigger")!);
    const funnel = byTestId(document.body, "customer");
    await openSelect(funnel);
    const picked = option(CUSTOMER_1.name);
    // 选项浮层挂在 body 上,不在漏斗 DOM 里,点它不算「外部点击」。
    expect(picked.closest(".ant-table-filter-dropdown")).toBeNull();
    await press(picked);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[1]).toEqual({ customer_id: ["c1"] });
  });
});

describe("entityColumn 在手机卡片工具条里", () => {
  it("放进「筛选」折叠区:同一个选择器,选中即交出完整筛选 patch", async () => {
    const filters: Record<string, string[]>[] = [];
    const { column } = columnOf("customer_id=c2");
    const search = clientSearchColumn<Row>({ title: "单号", dataIndex: "id" }, { param: "q", value: "" });
    const columns: ColumnsType<Row> = [search, column];
    const mounted = await show(
      <TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={columns} rows={[{ id: "r1", customer: "苏州精工" }]} onFilters={(next) => filters.push(next)} />,
    );
    // 检索框只给真正的关键词列;实体列是一组带标题的选择器。
    expect(mounted.host.querySelector("[data-test-id='list-cards-search-customer_id']")).toBeNull();
    const group = byTestId(mounted.host, "list-cards-entity-customer_id");
    expect(group.getAttribute("aria-label")).toBe("客户");
    await settle();
    expect(byTestId(group, "list-cards-entity-customer_id-picker").textContent).toContain(CUSTOMER_2.name);

    await openSelect(group);
    await press(option(CUSTOMER_1.name));
    expect(filters.at(-1)).toEqual({ q: [], customer_id: ["c1"] });

  });
});
