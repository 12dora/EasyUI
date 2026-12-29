/**
 * 列选项 `merge` 的纯函数:跨行怎么算(相邻同值、`mergeWithin` 只在上级范围内合并、成环不死循环)、
 * 屏幕顺序怎么还原(筛选 → 排序 → 当前页,与 antd `pageData` 同口径)、宿主 `onCell` 怎么合进来。
 */
import type { ColumnsType } from "antd/es/table";
import { describe, expect, it } from "vitest";

import type { MobileColumn } from "./table-columns";
import { applyMerge, displayedRows, hasMergeColumn, mergeBlocked, mergeOrderKnown, mergeSpans, MERGED_CELL_ATTR, motionWithMerge } from "./table-merge";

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

const CUSTOMER: MobileColumn<Row> = { title: "客户", dataIndex: "customer", key: "customer", merge: true };
const CONTRACT: MobileColumn<Row> = { title: "合同", dataIndex: "contract", key: "contract", merge: true, mergeWithin: "customer" };
const PRODUCT: MobileColumn<Row> = { title: "产品", dataIndex: "product", key: "product", sorter: (a, b) => a.product.localeCompare(b.product) };

describe("mergeSpans", () => {
  it("相邻同值合成一段,首行跨行、其余为 0;mergeWithin 在上级断开处也断开", () => {
    const spans = mergeSpans(ROWS, [CUSTOMER, CONTRACT, PRODUCT]);
    expect(spans.get(CUSTOMER)).toEqual([3, 0, 0, 2, 0]);
    expect(spans.get(CONTRACT)).toEqual([2, 0, 1, 1, 1]);
    expect(spans.has(PRODUCT)).toBe(false);
  });

  it("不写 mergeWithin 时跨上级合并;函数键按返回值比较", () => {
    const loose: MobileColumn<Row> = { ...CONTRACT, mergeWithin: undefined };
    const byInitial: MobileColumn<Row> = { title: "首字", key: "initial", merge: (row) => row.customer.slice(0, 1) };
    const spans = mergeSpans(ROWS, [loose, byInitial]);
    expect(spans.get(loose)).toEqual([2, 0, 2, 0, 1]);
    expect(spans.get(byInitial)).toEqual([3, 0, 0, 2, 0]);
  });

  it("没有 key / dataIndex 的两列函数键各算各的,不因 id 相同串用跨行", () => {
    const byCustomer: MobileColumn<Row> = { title: "客户", render: (_, row) => row.customer, merge: (row) => row.customer };
    const byContract: MobileColumn<Row> = { title: "合同", render: (_, row) => row.contract, merge: (row) => row.contract };
    const spans = mergeSpans(ROWS, [byCustomer, byContract]);
    expect(spans.get(byCustomer)).toEqual([3, 0, 0, 2, 0]);
    expect(spans.get(byContract)).toEqual([2, 0, 2, 0, 1]);
    const merged = applyMerge([byCustomer, byContract], ROWS) as MobileColumn<Row>[];
    expect(merged[1]!.onCell!(ROWS[2]!, 2)).toMatchObject({ rowSpan: 2 });
  });

  it("空键(null / undefined / 空串)从不合并,也让下级列在这里断开", () => {
    const rows = [
      { id: "1", customer: "", contract: "C1", product: "A" },
      { id: "2", customer: "", contract: "C1", product: "B" },
      { id: "3", customer: "华东", contract: "C1", product: "C" },
    ];
    const nullable: MobileColumn<Row> = { ...CUSTOMER, merge: (row) => (row.product === "C" ? undefined : null) };
    const spans = mergeSpans(rows, [CUSTOMER, CONTRACT, { ...nullable, key: "n" }]);
    expect(spans.get(CUSTOMER)).toEqual([1, 1, 1]);
    expect(spans.get(CONTRACT)).toEqual([1, 1, 1]);
    expect([...spans.values()][2]).toEqual([1, 1, 1]);
  });

  it("mergeWithin 成环或指向不存在的列时不死循环:环上先遇到的那一环不再看上级", () => {
    const a: MobileColumn<Row> = { ...CUSTOMER, mergeWithin: "contract" };
    const spans = mergeSpans(ROWS, [a, CONTRACT, { ...PRODUCT, key: "p", merge: true, mergeWithin: "missing" }]);
    expect(spans.get(CONTRACT)).toEqual([2, 0, 2, 0, 1]);
    expect(spans.get(a)).toEqual([2, 0, 1, 1, 1]);
    expect([...spans.values()][2]).toEqual([1, 1, 1, 1, 1]);
  });

  it("列组里的合并列同样生效", () => {
    const grouped: ColumnsType<Row> = [{ title: "往来", children: [CUSTOMER] }, PRODUCT];
    expect(hasMergeColumn(grouped)).toBe(true);
    expect(mergeSpans(ROWS, grouped).get(CUSTOMER)).toEqual([3, 0, 0, 2, 0]);
    expect(hasMergeColumn([PRODUCT])).toBe(false);
  });
});

describe("displayedRows", () => {
  it("排序后取当前页;页码超出末页时夹到末页", () => {
    const columns = [CUSTOMER, PRODUCT];
    const desc = displayedRows(ROWS, columns, { key: "product", order: "desc" }, { page: 1, pageSize: 2 });
    expect(desc.map((row) => row.id)).toEqual(["5", "4"]);
    expect(displayedRows(ROWS, columns, null, { page: 9, pageSize: 2 }).map((row) => row.id)).toEqual(["5"]);
    expect(displayedRows(ROWS, columns, null, null)).toBe(ROWS);
  });

  it("行数少于服务端总数且不超过一页 = 行已是当前页,不再切", () => {
    expect(displayedRows(ROWS, [CUSTOMER], null, { page: 3, pageSize: 10, total: 42 })).toBe(ROWS);
  });

  it("表头本地筛选(onFilter + filteredValue)先过滤", () => {
    const filtered: MobileColumn<Row> = { ...CUSTOMER, filteredValue: ["远航"], onFilter: (value, row) => row.customer === value };
    expect(displayedRows(ROWS, [filtered], null, null).map((row) => row.id)).toEqual(["4", "5"]);
  });
});

describe("applyMerge", () => {
  it("宿主 onCell 的属性保留;宿主给了 rowSpan 以宿主为准", () => {
    const hosted: MobileColumn<Row> = { ...CUSTOMER, onCell: () => ({ className: "host" }) };
    const owned: MobileColumn<Row> = { ...CONTRACT, mergeWithin: undefined, onCell: () => ({ rowSpan: 1 }) };
    const merged = applyMerge([hosted, owned], ROWS) as MobileColumn<Row>[];
    expect(merged[0]!.onCell!(ROWS[0]!, 0)).toEqual({ className: "host", rowSpan: 3, [MERGED_CELL_ATTR]: "true" });
    expect(merged[0]!.onCell!(ROWS[1]!, 1)).toEqual({ className: "host", rowSpan: 0 });
    expect(merged[0]!.onCell!(ROWS[3]!, 3)).toMatchObject({ rowSpan: 2 });
    expect(merged[1]!.onCell!(ROWS[1]!, 1)).toEqual({ rowSpan: 1 });
  });

  it("序号处不是这条记录(屏幕顺序对不上)时不合并这一格;不合并的列原样返回", () => {
    const merged = applyMerge([CUSTOMER, PRODUCT], ROWS) as MobileColumn<Row>[];
    expect(merged[0]!.onCell!(ROWS[1]!, 0)).toEqual({});
    expect(merged[1]).toBe(PRODUCT);
  });

  it("卡片、虚拟、展开、顺序不可知时不合并", () => {
    expect(mergeBlocked({})).toBe(false);
    expect(mergeBlocked({ cards: true })).toBe(true);
    expect(mergeBlocked({ virtualHeight: 300 })).toBe(true);
    expect(mergeBlocked({ expandable: {} })).toBe(true);
    expect(mergeBlocked({ unknownOrder: true })).toBe(true);
  });

  it("行拖拽生效时不合并;表头排序生效(拖拽停用)时照常合并", () => {
    expect(mergeBlocked({ sortable: { onReorder: () => undefined } })).toBe(true);
    expect(mergeBlocked({ sortable: { onReorder: () => undefined }, sorted: true })).toBe(false);
  });

  it("非受控表头筛选、多列排序 = 屏幕顺序不可知", () => {
    expect(mergeOrderKnown([CUSTOMER, PRODUCT])).toBe(true);
    expect(mergeOrderKnown([{ ...CUSTOMER, onFilter: () => true }])).toBe(false);
    expect(mergeOrderKnown([{ ...CUSTOMER, onFilter: () => true, filteredValue: null }])).toBe(true);
    expect(mergeOrderKnown([{ ...PRODUCT, sorter: { compare: () => 0, multiple: 1 } }])).toBe(false);
  });

  it("有合并列时关掉行动画", () => {
    expect(motionWithMerge(true, [CUSTOMER])).toBe(false);
    expect(motionWithMerge(true, [PRODUCT])).toBe(true);
    expect(motionWithMerge(false, [PRODUCT])).toBe(false);
  });
});
