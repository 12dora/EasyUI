// @vitest-environment happy-dom
/**
 * User risk: a merged 客户 cell that spans the wrong rows after a sort or a page change tells the reader
 * that an order belongs to another customer. Spans must follow the rows actually on screen (sorted,
 * filtered, current page only), keep the host's own `onCell`, never switch a table into virtual mode
 * behind the host's back, and leave the phone cards (one card per row) and expandable tables alone.
 */
import type { ColumnsType } from "antd/es/table";
import type { ReactNode, TdHTMLAttributes } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import { DataTable } from "./data-table";
import { DensityTable } from "./density-table";
import type { MobileColumn } from "./table-columns";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  customer: string;
  contract: string;
  product: string;
}

const ROWS: Row[] = [
  { id: "1", customer: "华东", contract: "C1", product: "A" },
  { id: "2", customer: "华东", contract: "C1", product: "B" },
  { id: "3", customer: "华东", contract: "C2", product: "C" },
  { id: "4", customer: "远航", contract: "C2", product: "D" },
  { id: "5", customer: "远航", contract: "C3", product: "E" },
];

const CUSTOMER: MobileColumn<Row> = { title: "客户", dataIndex: "customer", key: "customer", className: "c-customer", merge: true };
const CONTRACT: MobileColumn<Row> = { title: "合同", dataIndex: "contract", key: "contract", className: "c-contract", merge: true, mergeWithin: "customer" };
const PRODUCT: MobileColumn<Row> = { title: "产品", dataIndex: "product", key: "product", sorter: (a, b) => a.product.localeCompare(b.product) };
const COLUMNS: ColumnsType<Row> = [CUSTOMER, CONTRACT, PRODUCT];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function show(node: ReactNode): Promise<void> {
  if (view) await view.rerender(node);
  else view = await mount(node);
}

type ClientOverrides = Partial<ClientTableBaseProps<Row>> & { rows?: Row[] };

function client(overrides: ClientOverrides = {}) {
  return <ClientTable<Row> testId="m" rowKey="id" mobile="table" columns={COLUMNS} rows={ROWS} pagination={false} {...overrides} />;
}

/** 某一列画出来的格子:文字 + 跨几行(rowSpan 0 的格子 rc-table 不画)。 */
function cells(className: string): string[] {
  return Array.from(view!.host.querySelectorAll(`.ant-table-tbody td.${className}`)).map((cell) => `${cell.textContent ?? ""}×${cell.getAttribute("rowspan") ?? "1"}`);
}

describe("ClientTable merge", () => {
  it("相邻同值合成一格;合同只在同一客户内合并", async () => {
    await show(client());
    expect(cells("c-customer")).toEqual(["华东×3", "远航×2"]);
    expect(cells("c-contract")).toEqual(["C1×2", "C2×1", "C2×1", "C3×1"]);
    expect(view!.host.querySelectorAll("td[data-merged='true']")).toHaveLength(3);
  });

  it("排序后按屏幕顺序重算(受控 sort 与表头点击都一样)", async () => {
    await show(client({ sort: { key: "product", order: "desc" }, onSortChange: () => undefined }));
    expect(cells("c-customer")).toEqual(["远航×2", "华东×3"]);
    await view!.unmount();
    view = null;
    const shuffled = [ROWS[0]!, ROWS[3]!, ROWS[1]!, ROWS[4]!, ROWS[2]!];
    await show(client({ rows: shuffled }));
    expect(cells("c-customer")).toEqual(["华东×1", "远航×1", "华东×1", "远航×1", "华东×1"]);
    await click(view!.host.querySelector<HTMLElement>("th.ant-table-column-has-sorters")!);
    expect(cells("c-customer")).toEqual(["华东×3", "远航×2"]);
  });

  it("只在当前页内合并,翻页后重算", async () => {
    await show(client({ pagination: { pageSize: 2 } }));
    expect(cells("c-customer")).toEqual(["华东×2"]);
    await click(view!.host.querySelector<HTMLElement>(".ant-pagination-item-2")!);
    expect(cells("c-customer")).toEqual(["华东×1", "远航×1"]);
  });

  it("宿主 onCell 的属性保留;宿主给了 rowSpan 以宿主为准", async () => {
    const hosted: MobileColumn<Row> = { ...CUSTOMER, onCell: () => ({ "aria-describedby": "note" }) as TdHTMLAttributes<HTMLTableCellElement> };
    const owned: MobileColumn<Row> = { ...CONTRACT, onCell: () => ({ rowSpan: 1 }) };
    await show(client({ columns: [hosted, owned, PRODUCT] }));
    const customers = view!.host.querySelectorAll(".ant-table-tbody td.c-customer");
    expect(customers).toHaveLength(2);
    expect(customers[0]!.getAttribute("aria-describedby")).toBe("note");
    expect(cells("c-contract")).toHaveLength(5);
  });

  it("有合并列时不自动虚拟;显式 virtual 时不合并", async () => {
    const many = Array.from({ length: 250 }, (_, index) => ({ ...ROWS[index % 5]!, id: String(index) }));
    await show(client({ rows: many }));
    expect(view!.host.querySelector(".ant-table-virtual")).toBeNull();
    expect(view!.host.querySelector("td[data-merged]")).not.toBeNull();
    await show(client({ rows: many, columns: [PRODUCT] }));
    expect(view!.host.querySelector(".ant-table-virtual")).not.toBeNull();
    await view!.unmount();
    view = null;
    await show(client({ virtual: { height: 300 } }));
    expect(view!.host.querySelector("td[data-merged]")).toBeNull();
  });

  it("行拖拽生效时不合并;非受控表头筛选(顺序不可知)时不合并", async () => {
    await show(client({ sortable: { onReorder: () => undefined } }));
    expect(view!.host.querySelector("td[data-merged]")).toBeNull();
    await view!.unmount();
    view = null;
    const raw: MobileColumn<Row> = { ...PRODUCT, filters: [{ text: "A", value: "A" }], onFilter: (value, row) => row.product === value };
    await show(client({ columns: [CUSTOMER, CONTRACT, raw] }));
    expect(view!.host.querySelector("td[data-merged]")).toBeNull();
  });

  it("手机卡片一行一张卡;可展开表格不合并", async () => {
    await show(<CompactLayoutProvider compact>{client({ mobile: "auto" })}</CompactLayoutProvider>);
    expect(view!.host.querySelectorAll("li[data-row-key]")).toHaveLength(5);
    await view!.unmount();
    view = null;
    await show(client({ expandable: { expandedRowRender: (row) => row.product } }));
    expect(view!.host.querySelector("td[data-merged]")).toBeNull();
  });
});

describe("DensityTable merge", () => {
  it("antd 非受控的排序 / 页码经 onChange 记下,合并跟着屏幕顺序", async () => {
    const shuffled = [ROWS[0]!, ROWS[3]!, ROWS[1]!, ROWS[4]!, ROWS[2]!];
    await show(<DensityTable<Row> rowKey="id" columns={COLUMNS} dataSource={shuffled} pagination={{ pageSize: 3 }} />);
    expect(cells("c-customer")).toEqual(["华东×1", "远航×1", "华东×1"]);
    await click(view!.host.querySelector<HTMLElement>("th.ant-table-column-has-sorters")!);
    expect(cells("c-customer")).toEqual(["华东×3"]);
    await click(view!.host.querySelector<HTMLElement>(".ant-pagination-item-2")!);
    expect(cells("c-customer")).toEqual(["远航×2"]);
  });
});

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: [] });
  const noop = () => undefined;
  return {
    query: state,
    filtered: false,
    listParams: tableListParams(state),
    apply: noop,
    setSearch: noop,
    setFilter: noop,
    setSort: noop,
    setPage: noop,
    setPageSize: noop,
    reset: noop,
    toListParams: () => tableListParams(state),
  };
}

describe("DataTable merge", () => {
  it("服务端给的这一页按原顺序合并", async () => {
    const page = { items: ROWS, page: 1, pageSize: 20, total: 5 };
    await show(<DataTable<Row> testId="d" rowKey="id" mobile="table" columns={COLUMNS} page={page} query={stubQuery()} />);
    expect(cells("c-customer")).toEqual(["华东×3", "远航×2"]);
  });
});
