// @vitest-environment happy-dom
/**
 * 用户风险:明细行表(`expandedRowRender`)原先由 antd 单独插一条展开列,箭头整格垂直居中,邻格文字折行时
 * 对不上首行;现在箭头画进首个数据格(同树形行)。这里钉住:没有 antd 展开列、箭头与内容容器在首个数据格、
 * 点击 / 受控 / 初值 / 不可展开行占位 / 勾选列、整行点击路径,以及宿主自定义箭头不接管。
 */
import type { ColumnsType } from "antd/es/table";
import type { ExpandableConfig } from "antd/es/table/interface";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { withDefaultExpandIcon } from "./data-table-expand";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";
import { DataTableShell } from "./data-table-shell";
import type { TableExpandable } from "./table-expandable";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: Partial<DataTableLabels> = { expandRow: "展开", collapseRow: "收起" };

interface Row {
  id: string;
  name: string;
  note: string;
}

const ROWS: Row[] = [
  { id: "a", name: "华东集团", note: "一段会折成多行的备注文字" },
  { id: "b", name: "南方集团", note: "短备注" },
];

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name", width: 160 },
  { title: "备注", dataIndex: "note", key: "note", width: 120 },
];

const detail = (row: Row) => <p data-test-id={`detail-${row.id}`}>{row.name} 明细</p>;

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function table(expandable: TableExpandable<Row>, extra: { selection?: boolean; columns?: ColumnsType<Row> } = {}) {
  return (
    <ClientTable<Row>
      testId="detail"
      columns={extra.columns ?? COLUMNS}
      rows={ROWS}
      rowKey="id"
      labels={LABELS}
      mobile="table"
      pagination={false}
      expandable={expandable}
      rowSelection={extra.selection ? { selectedRowKeys: [] } : undefined}
    />
  );
}

function rowOf(key: string): HTMLElement {
  return view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`)!;
}

/** 首个数据格(跳过勾选列)。 */
function firstDataCell(key: string): HTMLElement {
  const cells = Array.from(rowOf(key).querySelectorAll<HTMLElement>("td"));
  return cells.find((cell) => !cell.classList.contains("ant-table-selection-column"))!;
}

function toggleOf(key: string): HTMLButtonElement {
  return firstDataCell(key).querySelector<HTMLButtonElement>("[data-part='expand-toggle']")!;
}

describe("expandedRowRender:箭头画进首个数据格", () => {
  it("没有 antd 展开列;箭头浮在首个数据格起始侧,内容包进 flow-root 容器", async () => {
    view = await mount(table({ expandedRowRender: detail }));
    expect(view.host.querySelector(".ant-table-row-expand-icon-cell, col.ant-table-expand-icon-col")).toBeNull();
    expect(rowOf("a").querySelectorAll("td")).toHaveLength(2);
    const toggle = toggleOf("a");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle.getAttribute("type")).toBe("button");
    expect(Array.from(toggle.classList)).toEqual(expect.arrayContaining(["float-start", "me-1"]));
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(toggle.getAttribute("aria-label")).toBe("展开");
    const content = firstDataCell("a").querySelector("[data-part='expand-cell-content']");
    expect(content?.textContent).toBe("华东集团");
  });

  it("非受控:点箭头展开 / 收起明细行,回调宿主 onExpand / onExpandedRowsChange", async () => {
    const onExpand = vi.fn();
    const onExpandedRowsChange = vi.fn();
    view = await mount(table({ expandedRowRender: detail, onExpand, onExpandedRowsChange }));
    await click(toggleOf("a"));
    expect(view.host.querySelector("[data-test-id='detail-a']")?.textContent).toBe("华东集团 明细");
    expect(toggleOf("a").getAttribute("aria-expanded")).toBe("true");
    expect(toggleOf("a").getAttribute("aria-label")).toBe("收起");
    expect(onExpand).toHaveBeenLastCalledWith(true, ROWS[0]);
    expect(onExpandedRowsChange).toHaveBeenLastCalledWith(["a"]);
    await click(toggleOf("a"));
    expect(toggleOf("a").getAttribute("aria-expanded")).toBe("false");
    expect(onExpand).toHaveBeenLastCalledWith(false, ROWS[0]);
    expect(onExpandedRowsChange).toHaveBeenLastCalledWith([]);
  });

  it("受控:以 expandedRowKeys 为准,点击只回调", async () => {
    const onExpand = vi.fn();
    view = await mount(table({ expandedRowRender: detail, expandedRowKeys: ["b"], onExpand }));
    expect(view.host.querySelector("[data-test-id='detail-b']")).not.toBeNull();
    expect(toggleOf("b").getAttribute("aria-expanded")).toBe("true");
    await click(toggleOf("a"));
    expect(onExpand).toHaveBeenCalledWith(true, ROWS[0]);
    expect(toggleOf("a").getAttribute("aria-expanded")).toBe("false");
  });

  it("defaultExpandedRowKeys 取初值;rowExpandable 为假的行画等宽占位", async () => {
    view = await mount(table({ expandedRowRender: detail, defaultExpandedRowKeys: ["a"], rowExpandable: (row) => row.id === "a" }));
    expect(toggleOf("a").getAttribute("aria-expanded")).toBe("true");
    expect(firstDataCell("b").querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(firstDataCell("b").querySelector("[data-part='expand-placeholder']")).not.toBeNull();
  });

  it("有勾选列时箭头落在勾选列之后的首个数据格", async () => {
    view = await mount(table({ expandedRowRender: detail }, { selection: true }));
    const selectionCell = rowOf("a").querySelector("td.ant-table-selection-column");
    expect(selectionCell?.querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(toggleOf("a")).not.toBeNull();
  });

  it("整行点击切换明细行,箭头状态同步", async () => {
    view = await mount(table({ expandedRowRender: detail }));
    await click(rowOf("b").querySelectorAll("td")[1]!);
    expect(view.host.querySelector("[data-test-id='detail-b']")).not.toBeNull();
    expect(toggleOf("b").getAttribute("aria-expanded")).toBe("true");
  });

  it("宿主自定义 expandIcon 不接管(仍是 antd 的独立展开列)", async () => {
    const expandIcon: ExpandableConfig<Row>["expandIcon"] = ({ onExpand, record }) => (
      <button type="button" data-test-id={`host-${record.id}`} onClick={(event) => onExpand(record, event)} />
    );
    view = await mount(table({ expandedRowRender: detail, expandIcon }));
    expect(view.host.querySelector("td.ant-table-row-expand-icon-cell [data-test-id='host-a']")).not.toBeNull();
  });
});

describe("expandedRowRender:宿主意图与合并单元格", () => {
  it("showExpandColumn: false:哪里都不画箭头,也没有 antd 展开列", async () => {
    view = await mount(table({ expandedRowRender: detail, showExpandColumn: false, }));
    expect(view.host.querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(view.host.querySelector(".ant-table-row-expand-icon-cell")).toBeNull();
  });

  it("落点列有 onCell(合并单元格):保留 antd 展开列,被合并的行也有自己的箭头", async () => {
    const columns: ColumnsType<Row> = [
      { ...COLUMNS[0]!, onCell: (_row, index) => ({ rowSpan: index === 0 ? 2 : 0 }) },
      COLUMNS[1]!,
    ];
    view = await mount(table({ expandedRowRender: detail }, { columns }));
    expect(rowOf("b").querySelector(".ant-table-row-expand-icon-cell [data-part='expand-toggle']")).not.toBeNull();
    await click(rowOf("b").querySelector<HTMLElement>("[data-part='expand-toggle']")!);
    expect(view.host.querySelector("[data-test-id='detail-b']")).not.toBeNull();
  });

  it("有勾选列时 expandIconColumnIndex: 3 = 第二个数据列", async () => {
    view = await mount(table({ expandedRowRender: detail, expandIconColumnIndex: 3 }, { selection: true }));
    const cells = Array.from(rowOf("a").querySelectorAll<HTMLElement>("td")).filter((cell) => !cell.classList.contains("ant-table-selection-column"));
    expect(cells[0]!.querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(cells[1]!.querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(view.host.querySelector(".ant-table-row-expand-icon-cell")).toBeNull();
  });

  it("首列固定在左侧:箭头仍画在首个数据格", async () => {
    view = await mount(table({ expandedRowRender: detail }, { columns: [{ ...COLUMNS[0]!, fixed: "left" }, COLUMNS[1]!] }));
    expect(firstDataCell("a").classList.contains("ant-table-cell-fix-left") || firstDataCell("a").className.includes("fix")).toBe(true);
    expect(toggleOf("a")).not.toBeNull();
    expect(view.host.querySelector(".ant-table-row-expand-icon-cell")).toBeNull();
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

describe("DataTable + expandedRowRender", () => {
  it("同一套:箭头在首个数据格,点击展开", async () => {
    const page = { items: ROWS, page: 1, pageSize: 20, total: 2 };
    view = await mount(<DataTable<Row> testId="dt" columns={COLUMNS} page={page} query={stubQuery()} rowKey="id" labels={LABELS} mobile="table" expandable={{ expandedRowRender: detail }} />);
    expect(view.host.querySelector(".ant-table-row-expand-icon-cell")).toBeNull();
    await click(toggleOf("a"));
    expect(view.host.querySelector("[data-test-id='detail-a']")).not.toBeNull();
  });
});

describe("EasyUI icon + expandedRowRender(DataTableShell)", () => {
  it("箭头同样画进首个数据格,点击展开 / 收起", async () => {
    const expandable = withDefaultExpandIcon<Row>({ expandedRowRender: detail }, { expandRow: "展开", collapseRow: "收起" });
    view = await mount(<DataTableShell<Row> testId="shell" columns={COLUMNS} dataSource={ROWS} rowKey="id" expandable={expandable} />);
    expect(view.host.querySelector(".ant-table-row-expand-icon-cell")).toBeNull();
    await click(toggleOf("a"));
    expect(view.host.querySelector("[data-test-id='detail-a']")).not.toBeNull();
    await click(toggleOf("a"));
    expect(toggleOf("a").getAttribute("aria-expanded")).toBe("false");
  });
});
