/**
 * User risk: 树形表首列的悬挂缩进靠「只包箭头所在那一列的 render 结果」。包错列,
 * 箭头那列的长名字照样钻到箭头下面折行;包了宿主自定义箭头的表,内联箭头会把内容挤到下一行;
 * 动了旧写法 `{ children, props }` 的 props,单元格合并就散了。这里钉住选列口径与 render 包装。
 */
import { Table } from "antd";
import type { ColumnType, ColumnsType } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { isValidElement, type ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { hasNestedRows, markEasyExpandIcon, withDefaultExpandIcon, withoutIdleExpandIcon } from "./data-table-expand";
import { withExpandCellContent } from "./data-table-expand-cell";

interface Row {
  id: string;
  name: string;
  children?: Row[];
  kids?: Row[];
}

const TREE: Row[] = [
  { id: "a", name: "华东集团", children: [{ id: "a1", name: "华东一厂" }] },
  { id: "b", name: "独立客户" },
];
const FLAT: Row[] = [{ id: "b", name: "独立客户" }];

const EASY: ExpandableConfig<Row> = { expandIcon: markEasyExpandIcon(() => null) };

const name: ColumnType<Row> = { title: "客户", dataIndex: "name", key: "name" };
const owner: ColumnType<Row> = { title: "负责人", dataIndex: "owner", key: "owner" };

function renderOf(columns: ColumnsType<Row>, index: number): ColumnType<Row>["render"] {
  return (columns[index] as ColumnType<Row>).render;
}

function cellOf(column: ColumnType<Row>, value: unknown): unknown {
  return column.render!(value, TREE[0]!, 0);
}

function contentPart(node: unknown): ReactElement<{ children?: unknown }> {
  expect(isValidElement(node)).toBe(true);
  const element = node as ReactElement<{ children?: unknown }>;
  const span = (element.type as (props: { children?: unknown }) => ReactElement<Record<string, unknown>>)(element.props);
  expect(span.props["data-part"]).toBe("expand-cell-content");
  expect(String(span.props.className)).toContain("flow-root");
  return element;
}

describe("hasNestedRows", () => {
  it("counts truthy child arrays (empty arrays too) under the configured key", () => {
    expect(hasNestedRows(TREE, undefined)).toBe(true);
    expect(hasNestedRows(FLAT, undefined)).toBe(false);
    expect(hasNestedRows([{ id: "x", name: "x", children: [] }], undefined)).toBe(true);
    expect(hasNestedRows([{ id: "x", name: "x", kids: [] }], "kids")).toBe(true);
    expect(hasNestedRows([{ id: "x", name: "x", children: [] }], "kids")).toBe(false);
  });
});

describe("withDefaultExpandIcon", () => {
  it("adds a marked EasyUI icon when rows are nested (or rows are not given)", () => {
    expect(withDefaultExpandIcon<Row>({}, undefined, TREE)?.expandIcon).toBeTypeOf("function");
    expect(withDefaultExpandIcon<Row>({}, undefined)?.expandIcon).toBeTypeOf("function");
  });

  it("leaves the icon out when no row is expandable, so antd does not force tree mode", () => {
    expect(withDefaultExpandIcon<Row>({}, undefined, FLAT)?.expandIcon).toBeUndefined();
  });

  it("keeps the icon for expandedRowRender tables and never replaces a host icon", () => {
    expect(withDefaultExpandIcon<Row>({ expandedRowRender: () => null }, undefined, FLAT)?.expandIcon).toBeTypeOf("function");
    const host = () => null;
    expect(withDefaultExpandIcon<Row>({ expandIcon: host }, undefined, TREE)?.expandIcon).toBe(host);
    expect(withDefaultExpandIcon<Row>({ expandIcon: host }, undefined, FLAT)?.expandIcon).toBe(host);
  });

  it("drops an EasyUI icon on flat data and accepts a precomputed boolean", () => {
    expect(withDefaultExpandIcon<Row>(EASY, undefined, FLAT)?.expandIcon).toBeUndefined();
    expect(withDefaultExpandIcon<Row>(EASY, undefined, false)?.expandIcon).toBeUndefined();
    expect(withDefaultExpandIcon<Row>(EASY, undefined, true)?.expandIcon).toBe(EASY.expandIcon);
    expect(withDefaultExpandIcon<Row>({}, undefined, true)?.expandIcon).toBeTypeOf("function");
  });
});

describe("withoutIdleExpandIcon", () => {
  it("removes only an EasyUI icon, only without nested rows", () => {
    expect(withoutIdleExpandIcon<Row>(EASY, false)).toEqual({ ...EASY, expandIcon: undefined });
    expect(withoutIdleExpandIcon<Row>(EASY, true)).toBe(EASY);
    const host: ExpandableConfig<Row> = { expandIcon: () => null };
    expect(withoutIdleExpandIcon<Row>(host, false)).toBe(host);
    const detail: ExpandableConfig<Row> = { ...EASY, expandedRowRender: () => null };
    expect(withoutIdleExpandIcon<Row>(detail, false)).toBe(detail);
    expect(withoutIdleExpandIcon<Row>(undefined, false)).toBeUndefined();
  });
});

describe("withExpandCellContent", () => {
  it("wraps the first leaf column only", () => {
    const columns = withExpandCellContent<Row>([name, owner], { expandable: EASY, rows: TREE });
    expect(renderOf(columns, 0)).toBeTypeOf("function");
    expect(renderOf(columns, 1)).toBeUndefined();
    contentPart(cellOf(columns[0] as ColumnType<Row>, "华东集团"));
  });

  it("returns the columns untouched without nesting, with a host icon, or for expandedRowRender", () => {
    const columns: ColumnsType<Row> = [name, owner];
    expect(withExpandCellContent(columns, { expandable: EASY, rows: FLAT })).toBe(columns);
    expect(withExpandCellContent(columns, { expandable: { expandIcon: () => null }, rows: TREE })).toBe(columns);
    expect(withExpandCellContent(columns, { expandable: { ...EASY, expandedRowRender: () => null }, rows: TREE })).toBe(columns);
    expect(withExpandCellContent(columns, { expandable: undefined, rows: TREE })).toBe(columns);
  });

  it("takes a precomputed nested flag instead of rows", () => {
    const columns: ColumnsType<Row> = [name, owner];
    expect(withExpandCellContent(columns, { expandable: EASY, nested: false })).toBe(columns);
    expect(renderOf(withExpandCellContent<Row>(columns, { expandable: EASY, nested: true }), 0)).toBeTypeOf("function");
  });

  it("skips top-level responsive columns hidden at the current breakpoint", () => {
    const wide: ColumnType<Row> = { ...owner, responsive: ["md"] };
    const phone = withExpandCellContent<Row>([wide, name], { expandable: EASY, nested: true, screens: { xs: true, md: false } });
    expect(renderOf(phone, 0)).toBeUndefined();
    expect(renderOf(phone, 1)).toBeTypeOf("function");
    const desktop = withExpandCellContent<Row>([wide, name], { expandable: EASY, nested: true, screens: { xs: true, md: true } });
    expect(renderOf(desktop, 0)).toBeTypeOf("function");
    const unknown = withExpandCellContent<Row>([wide, name], { expandable: EASY, nested: true });
    expect(renderOf(unknown, 0)).toBeTypeOf("function");
  });

  it("skips hidden columns and descends into column groups", () => {
    const hidden: ColumnType<Row> = { ...owner, hidden: true };
    const group = { title: "基本信息", children: [name, owner] };
    const columns = withExpandCellContent<Row>([hidden, group], { expandable: EASY, rows: TREE });
    expect(renderOf(columns, 0)).toBeUndefined();
    const children = (columns[1] as { children: ColumnsType<Row> }).children;
    expect(renderOf(children, 0)).toBeTypeOf("function");
    expect(renderOf(children, 1)).toBeUndefined();
  });

  it("follows expandIconColumnIndex and antd's selection-column offset", () => {
    const configured = withExpandCellContent<Row>([name, owner], { expandable: { ...EASY, expandIconColumnIndex: 1 }, rows: TREE });
    expect(renderOf(configured, 1)).toBeTypeOf("function");
    const selected = withExpandCellContent<Row>([name, owner], { expandable: EASY, rows: TREE, selection: true });
    expect(renderOf(selected, 0)).toBeTypeOf("function");
    const placed = withExpandCellContent<Row>([owner, Table.SELECTION_COLUMN as ColumnType<Row>, name], {
      expandable: EASY,
      rows: TREE,
      selection: true,
    });
    expect(placed[1]).toBe(Table.SELECTION_COLUMN);
    expect(renderOf(placed, 2)).toBeUndefined();
    expect(renderOf(placed, 1)).toBeUndefined();
  });

  it("wraps only the children of a legacy { children, props } render and keeps props", () => {
    const legacy: ColumnType<Row> = { ...name, render: (value) => ({ children: value, props: { colSpan: 2 } }) as never };
    const [wrapped] = withExpandCellContent<Row>([legacy], { expandable: EASY, rows: TREE });
    const cell = cellOf(wrapped as ColumnType<Row>, "华东集团") as { children: unknown; props: { colSpan: number } };
    expect(cell.props.colSpan).toBe(2);
    expect(contentPart(cell.children).props.children).toBe("华东集团");
  });

  it("keeps a plain string child (ellipsis titles read it) and drops invalid objects", () => {
    const [plain] = withExpandCellContent<Row>([name], { expandable: EASY, rows: TREE });
    expect(contentPart(cellOf(plain as ColumnType<Row>, "华东集团")).props.children).toBe("华东集团");
    expect(contentPart(cellOf(plain as ColumnType<Row>, { odd: true })).props.children).toBeNull();
  });
});
