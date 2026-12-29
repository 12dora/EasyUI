// @vitest-environment happy-dom
/**
 * User risk:树形列表的首列名字 ① 整张表一行可展开的都没有时也被推右 24px;
 * ② 长名字折行后第二行钻到箭头下面、从单元格左边重新起行。这里钉住 DOM 结构(happy-dom 不排版):
 * 没有父行 → 不画箭头 / 占位、首列不进树形模式;有父行 → 箭头 / 占位是浮动方块(不再写死 float-left),
 * 首列内容包进 `expand-cell-content`(flow-root),勾选列、`ellipsis` 标题、宿主箭头
 * 与 ClientTable 都按同一口径。
 */
import { Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableBaseProps, type DataTableLabels } from "./data-table";
import { withDefaultExpandIcon } from "./data-table-expand";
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

const LONG = "华东区域制造集团有限公司(含下属三家全资子公司与两家控股企业)";
const TREE: Row[] = [
  { id: "a", name: LONG, children: [{ id: "a1", name: "华东一厂", children: [{ id: "a11", name: "一厂车间" }] }] },
  { id: "c", name: "独立客户" },
];
const FLAT: Row[] = [
  { id: "c", name: "独立客户" },
  { id: "d", name: LONG },
];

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

type Overrides = Partial<DataTableBaseProps<Row>>;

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
      expandable={{ expandedRowKeys: ["a", "a1"] }}
      {...overrides}
    />,
  );
}

function all(selector: string): HTMLElement[] {
  return Array.from(view!.host.querySelectorAll<HTMLElement>(selector));
}

/** 某行的第 n 个 td(0 起)。 */
function cellOf(key: string, index = 0): HTMLElement {
  const cell = view!.host.querySelectorAll<HTMLElement>(`tr[data-row-key='${key}'] > td`)[index];
  if (!cell) throw new Error(`Missing cell ${key}#${index}`);
  return cell;
}

function classesOf(element: Element | null): string[] {
  return (element?.getAttribute("class") ?? "").split(/\s+/);
}

describe("tree first column — nothing expandable", () => {
  it("renders no chevron, no placeholder and no tree indent; names start flush", async () => {
    await renderTable(FLAT);
    expect(all("[data-part='expand-toggle'], [data-part='expand-placeholder']")).toHaveLength(0);
    expect(all(".ant-table-cell-with-append, .ant-table-row-indent")).toHaveLength(0);
    expect(all("[data-part='expand-cell-content']")).toHaveLength(0);
    expect(cellOf("d").textContent).toBe(LONG);
  });
});

describe("tree first column — hanging indent", () => {
  it("parents get a floating 24px toggle, leaves an aria-hidden placeholder of the same box", async () => {
    await renderTable(TREE);
    const toggle = cellOf("a").querySelector("[data-part='expand-toggle']");
    expect(classesOf(toggle)).toEqual(expect.arrayContaining(["float-start", "me-1", "h-6", "w-6"]));
    expect(classesOf(toggle)).not.toContain("float-left");
    const placeholder = cellOf("c").querySelector("[data-part='expand-placeholder']");
    expect(placeholder?.getAttribute("aria-hidden")).toBe("true");
    expect(classesOf(placeholder)).toEqual(expect.arrayContaining(["float-start", "me-1", "h-6", "w-6"]));
  });

  it("wraps the first-column content in one flow-root box at every level, after the indent and icon", async () => {
    await renderTable(TREE);
    for (const key of ["a", "a1", "a11", "c"]) {
      const cell = cellOf(key);
      const children = Array.from(cell.children);
      const content = children.find((child) => child.getAttribute("data-part") === "expand-cell-content") ?? null;
      expect(classesOf(content)).toContain("flow-root");
      expect(cell.lastElementChild).toBe(content);
      expect(children.some((child) => child.classList.contains("ant-table-row-indent"))).toBe(true);
    }
    expect(cellOf("a").querySelector("[data-part='expand-cell-content']")?.textContent).toBe(LONG);
    expect(cellOf("a11").querySelector(".ant-table-row-indent")?.className).toContain("indent-level-2");
    expect(cellOf("a", 1).querySelector("[data-part='expand-cell-content']")).toBeNull();
  });

  it("keeps the ellipsis title of a plain-string cell", async () => {
    await renderTable(TREE, { columns: [{ title: "客户", dataIndex: "name", key: "name", ellipsis: true }] });
    expect(cellOf("a").getAttribute("title")).toBe(LONG);
    expect(classesOf(cellOf("a").querySelector("[data-part='expand-cell-content']"))).toEqual(
      expect.arrayContaining(["[.ant-table-cell-ellipsis_&]:overflow-hidden", "[.ant-table-cell-ellipsis_&]:text-ellipsis"]),
    );
  });

  it("with row selection the chevron and the wrapper move to the first data column together", async () => {
    await renderTable(TREE, { rowSelection: { selectedRowKeys: [] } });
    expect(cellOf("a", 0).querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(cellOf("a", 1).querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(cellOf("a", 1).querySelector("[data-part='expand-cell-content']")?.textContent).toBe(LONG);
  });

  it("a host expandIcon keeps its own layout: no content wrapper", async () => {
    await renderTable(TREE, { expandable: { expandedRowKeys: [], expandIcon: () => <i data-test-id="host-icon" /> } });
    expect(all("[data-test-id='host-icon']").length).toBeGreaterThan(0);
    expect(all("[data-part='expand-cell-content']")).toHaveLength(0);
  });
});

describe("ClientTable expandable", () => {
  it("uses the same chevron and hanging-indent wrapper; flat rows stay flush", async () => {
    installDesktop();
    view = await mount(<ClientTable<Row> testId="client" rowKey="id" columns={COLUMNS} rows={TREE} labels={LABELS} expandable={{}} />);
    expect(cellOf("a").querySelector("[data-part='expand-toggle']")?.getAttribute("aria-label")).toBe("展开");
    expect(cellOf("c").querySelector("[data-part='expand-cell-content']")).not.toBeNull();
    await view.rerender(<ClientTable<Row> testId="client" rowKey="id" columns={COLUMNS} rows={FLAT} labels={LABELS} expandable={{}} />);
    expect(all("[data-part='expand-toggle'], [data-part='expand-placeholder'], [data-part='expand-cell-content']")).toHaveLength(0);
  });
});

describe("DataTableShell and raw antd Table with EasyUI icon", () => {
  it("DataTableShell applies the same rule: flat rows flush, nested rows wrapped", async () => {
    function Shell({ rows }: { rows: Row[] }) {
      const expandable = withDefaultExpandIcon<Row>({ rowExpandable: (row) => Boolean(row.children) }, LABELS);
      return <DataTableShell<Row> rowKey="id" columns={COLUMNS} dataSource={rows} expandable={expandable} />;
    }
    installDesktop();
    view = await mount(<Shell rows={FLAT} />);
    expect(all("[data-part='expand-placeholder'], [data-part='expand-toggle'], .ant-table-row-indent")).toHaveLength(0);
    await view.rerender(<Shell rows={TREE} />);
    expect(cellOf("a").querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(cellOf("c").querySelector("[data-part='expand-cell-content']")).not.toBeNull();
    await click(cellOf("a").querySelector<HTMLElement>("[data-part='expand-toggle']")!);
    expect(view.host.querySelector("tr[data-row-key='a1']")).not.toBeNull();
  });

  it("works on a plain antd Table with withDefaultExpandIcon", async () => {
    function Plain() {
      const expandable = withDefaultExpandIcon<Row>({ rowExpandable: (row) => Boolean(row.children) }, LABELS, TREE);
      return <Table<Row> rowKey="id" columns={COLUMNS} dataSource={TREE} pagination={false} expandable={expandable} />;
    }
    installDesktop();
    view = await mount(<Plain />);
    expect(cellOf("a").querySelector("[data-part='expand-toggle']")).not.toBeNull();
    expect(cellOf("c").querySelector("[data-part='expand-placeholder']")).not.toBeNull();
  });
});
