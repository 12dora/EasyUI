// @vitest-environment happy-dom
/**
 * User risk:分组行(懒加载子行)与大量独立行混排时,inline 版式给每个叶子行留占位,
 * 名称整体右移一格。`expandPlacement="column"` 把箭头放进独立窄列:名称列不再有缩进 span / 占位,
 * 子行靠内容内边距看出层级。这里钉住 DOM 结构(happy-dom 不排版)、默认值不变、退回 inline 的条件。
 */
import { Table } from "antd";
import type { ColumnType, ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { markEasyExpandIcon, withDefaultExpandIcon } from "./data-table-expand";
import { EXPAND_COLUMN_KEY, EXPAND_COLUMN_WIDTH, rowLevels, withExpandColumn } from "./data-table-expand-column";
import { DataTableShell } from "./data-table-shell";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
  expandRow: "展开",
  collapseRow: "收起",
};

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

/** 混合树表:分组行(一个已加载、一个懒加载 `[]`)+ 独立行。 */
const MIXED: Row[] = [
  { id: "g", name: "华东集团", children: [{ id: "g1", name: "华东一厂", children: [{ id: "g11", name: "一厂车间" }] }] },
  { id: "lazy", name: "远航贸易集团", children: [] },
  { id: "c", name: "独立客户" },
];
const FLAT: Row[] = [{ id: "c", name: "独立客户" }];

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name" },
  { title: "编号", dataIndex: "id", key: "id" },
];

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

function installDesktop(): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}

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

function pageOf(items: Row[]): Page<Row> {
  return { items, page: 1, pageSize: 20, total: items.length };
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

type Overrides = Partial<Parameters<typeof DataTable<Row>>[0]>;

async function renderTable(items: Row[], overrides: Overrides = {}) {
  installDesktop();
  view = await mount(
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      page={pageOf(items)}
      query={stubQuery()}
      labels={LABELS}
      expandable={{ expandedRowKeys: ["g", "g1"] }}
      expandPlacement="column"
      {...overrides}
    />,
  );
}

function all(selector: string): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>(selector));
}

function cellOf(key: string, index = 0): HTMLElement {
  const cell = view!.host.querySelectorAll<HTMLElement>(`tr[data-row-key='${key}'] > td`)[index];
  if (!cell) throw new Error(`Missing cell ${key}#${index}`);
  return cell;
}

function contentOf(key: string, index = 1): HTMLElement | null {
  return cellOf(key, index).querySelector<HTMLElement>("[data-part='expand-column-content']");
}

describe("expandPlacement='column' — DataTable", () => {
  it("puts the toggle in a leading untitled column and renders names flush without indent span or placeholder", async () => {
    await renderTable(MIXED);
    const header = view!.host.querySelector("thead th");
    expect(header?.getAttribute("data-part")).toBe("expand-column");
    expect(header?.textContent).toBe("");
    expect(cellOf("g", 0).getAttribute("data-part")).toBe("expand-column");
    expect(cellOf("g", 0).classList.contains("eui-expand-column")).toBe(true);
    expect(cellOf("g", 0).querySelector("[data-part='expand-toggle']")?.getAttribute("aria-label")).toBe("收起");
    expect(cellOf("lazy", 0).querySelector("[data-part='expand-toggle']")).not.toBeNull();
    for (const key of ["g", "g1", "g11", "lazy", "c"]) {
      expect(cellOf(key, 1).querySelector(".ant-table-row-indent, [data-part='expand-toggle']")).toBeNull();
      expect(contentOf(key)).not.toBeNull();
    }
    expect(all("[data-part='expand-placeholder'], [data-part='expand-cell-content']")).toHaveLength(0);
    expect(contentOf("c")?.textContent).toBe("独立客户");
  });

  it("indents child content by level (16px default) and leaves top-level rows unpadded", async () => {
    await renderTable(MIXED);
    expect(contentOf("g")?.getAttribute("data-level")).toBe("0");
    expect(contentOf("g")?.getAttribute("style") ?? "").not.toContain("padding");
    expect(contentOf("g1")?.getAttribute("data-level")).toBe("1");
    expect(contentOf("g1")?.style.paddingInlineStart).toBe("16px");
    expect(contentOf("g11")?.style.paddingInlineStart).toBe("32px");
  });

  it("honours childIndent", async () => {
    await renderTable(MIXED, { childIndent: 24 });
    expect(contentOf("g11")?.style.paddingInlineStart).toBe("48px");
  });

  it("antd's indent span inside the expand column has zero width at every level", async () => {
    await renderTable(MIXED);
    const indent = cellOf("g11", 0).querySelector<HTMLElement>(".ant-table-row-indent");
    expect(indent?.style.paddingLeft).toBe("0px");
  });

  it("toggles through the dedicated column", async () => {
    await renderTable(MIXED, { expandable: { defaultExpandedRowKeys: [] } });
    expect(view!.host.querySelector("tr[data-row-key='g1']")).toBeNull();
    await click(cellOf("g", 0).querySelector<HTMLElement>("[data-part='expand-toggle']")!);
    expect(view!.host.querySelector("tr[data-row-key='g1']")).not.toBeNull();
  });

  it("with row selection the column sits between the checkbox and the name", async () => {
    await renderTable(MIXED, { rowSelection: { selectedRowKeys: [] } });
    expect(cellOf("g", 0).classList.contains("ant-table-selection-column")).toBe(true);
    expect(cellOf("g", 1).getAttribute("data-part")).toBe("expand-column");
    expect(cellOf("g", 1).querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(cellOf("g", 2).querySelector("[data-part='expand-column-content']")?.textContent).toBe("华东集团");
  });

  it("flat data adds no column and no toggle", async () => {
    await renderTable(FLAT);
    expect(all("[data-part='expand-column'], [data-part='expand-toggle'], .ant-table-row-indent")).toHaveLength(0);
    expect(cellOf("c").textContent).toBe("独立客户");
  });

  it("default placement keeps 0.5.1 inline behaviour", async () => {
    await renderTable(MIXED, { expandPlacement: undefined });
    expect(all("[data-part='expand-column']")).toHaveLength(0);
    expect(cellOf("c").querySelector("[data-part='expand-placeholder']")).not.toBeNull();
    expect(cellOf("c").querySelector("[data-part='expand-cell-content']")).not.toBeNull();
  });

  it("a host expandIcon stays inline (no dedicated column)", async () => {
    await renderTable(MIXED, { expandable: { expandIcon: () => <i data-test-id="host-icon" /> } });
    expect(all("[data-test-id='host-icon']").length).toBeGreaterThan(0);
    expect(all("[data-part='expand-column'], [data-part='expand-column-content']")).toHaveLength(0);
  });
});

describe("expandPlacement='column' — ClientTable and DataTableShell", () => {
  it("ClientTable uses the same column", async () => {
    installDesktop();
    view = await mount(
      <ClientTable<Row> testId="client" rowKey="id" columns={COLUMNS} rows={MIXED} labels={LABELS} expandable={{}} expandPlacement="column" />,
    );
    expect(cellOf("g", 0).querySelector("[data-part='expand-toggle']")?.getAttribute("aria-label")).toBe("展开");
    expect(all("[data-part='expand-placeholder']")).toHaveLength(0);
    expect(contentOf("c")).not.toBeNull();
  });

  it("DataTableShell with EasyUI icon gets the column; JSX-free columns required", async () => {
    function Shell() {
      const expandable = withDefaultExpandIcon<Row>({ rowExpandable: (row) => Boolean(row.children) }, LABELS);
      return (
        <DataTableShell<Row> rowKey="id" columns={COLUMNS} dataSource={MIXED} expandable={expandable} expandPlacement="column" />
      );
    }
    installDesktop();
    view = await mount(<Shell />);
    expect(cellOf("g", 0).getAttribute("data-part")).toBe("expand-column");
    expect(cellOf("g", 0).querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(all("[data-part='expand-placeholder']")).toHaveLength(0);
    await click(cellOf("g", 0).querySelector<HTMLElement>("[data-part='expand-toggle']")!);
    expect(contentOf("g1")?.style.paddingInlineStart).toBe("16px");
  });

  it("DataTableShell without an EasyUI icon keeps antd's own inline icon", async () => {
    installDesktop();
    view = await mount(<DataTableShell<Row> rowKey="id" columns={COLUMNS} dataSource={MIXED} expandable={{}} expandPlacement="column" />);
    expect(all("[data-part='expand-column']")).toHaveLength(0);
  });
});

describe("pure helpers", () => {
  it("rowLevels records each row's depth under the configured key", () => {
    const levels = rowLevels(MIXED, undefined);
    expect(levels.get(MIXED[0]!)).toBe(0);
    expect(levels.get(MIXED[0]!.children![0]!)).toBe(1);
    expect(levels.get(MIXED[0]!.children![0]!.children![0]!)).toBe(2);
    const kids = [{ id: "a", kids: [{ id: "b" }] }];
    expect(rowLevels(kids, "kids").get(kids[0]!.kids[0]!)).toBe(1);
  });

  it("withExpandColumn inserts the column at the icon's leaf and zeroes indentSize; leaves render no icon", () => {
    const icon = markEasyExpandIcon(() => <b data-test-id="icon" />);
    const result = withExpandColumn<Row>(COLUMNS, { expandable: { expandIcon: icon, indentSize: 20 }, nested: true });
    const [first, second] = result.columns as ColumnType<Row>[];
    expect(first?.key).toBe(EXPAND_COLUMN_KEY);
    expect(first?.width).toBe(EXPAND_COLUMN_WIDTH);
    expect(first?.title).toBeUndefined();
    expect(second?.key).toBe("name");
    expect(result.expandable?.indentSize).toBe(0);
    const base = { prefixCls: "ant-table", expanded: false, record: MIXED[2]!, onExpand: () => undefined };
    expect(result.expandable?.expandIcon?.({ ...base, expandable: false })).toBeNull();
    expect(result.expandable?.expandIcon?.({ ...base, expandable: true })).not.toBeNull();
  });

  it("withExpandColumn follows expandIconColumnIndex and a start-fixed first column", () => {
    const icon = markEasyExpandIcon(() => null);
    const fixed: ColumnsType<Row> = [{ ...COLUMNS[0]!, fixed: "left" }, COLUMNS[1]!];
    const pinned = withExpandColumn<Row>(fixed, { expandable: { expandIcon: icon }, nested: true }).columns as ColumnType<Row>[];
    expect(pinned[0]?.fixed).toBe("left");
    const second = withExpandColumn<Row>(COLUMNS, { expandable: { expandIcon: icon, expandIconColumnIndex: 1 }, nested: true });
    expect((second.columns as ColumnType<Row>[]).map((column) => column.key)).toEqual(["name", EXPAND_COLUMN_KEY, "id"]);
  });

  it("withExpandColumn leaves non-EasyUI, expandedRowRender and flat configs untouched", () => {
    const icon = markEasyExpandIcon(() => null);
    const host = { expandIcon: () => null };
    expect(withExpandColumn<Row>(COLUMNS, { expandable: host, nested: true }).columns).toBe(COLUMNS);
    const rowRender = { expandIcon: icon, expandedRowRender: () => null };
    expect(withExpandColumn<Row>(COLUMNS, { expandable: rowRender, nested: true }).columns).toBe(COLUMNS);
    expect(withExpandColumn<Row>(COLUMNS, { expandable: { expandIcon: icon }, nested: false }).columns).toBe(COLUMNS);
    expect(withExpandColumn<Row>(COLUMNS, { expandable: undefined }).columns).toBe(COLUMNS);
  });

  it("a raw antd Table can use the helper output directly", async () => {
    const icon = markEasyExpandIcon(() => <b data-part="expand-toggle" />);
    const tree = withExpandColumn<Row>(COLUMNS, { expandable: { expandIcon: icon }, nested: true, levels: rowLevels(MIXED, undefined) });
    installDesktop();
    view = await mount(<Table<Row> rowKey="id" columns={tree.columns} dataSource={MIXED} pagination={false} expandable={tree.expandable} />);
    expect(cellOf("g", 0).querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(cellOf("c", 0).querySelector("[data-part='expand-toggle']")).toBeNull();
  });
});
