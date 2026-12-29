// @vitest-environment happy-dom
/**
 * User risk:column 版式按页判定父行时,箭头列翻页时出现又消失(名称列左右跳、列位置变);
 * 箭头沿用 inline 的浮动 + 8px 端侧间距,窄列被撑到 40px;宿主原地给懒加载父行塞 children 时,
 * 新子行查不到层级、不缩进。这里钉住:列一旦出现就保持、inline 版式不受影响、箭头不浮动、懒加载子行缩进。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DataTable, type DataTableBaseProps, type DataTableLabels } from "./data-table";
import { TableExpandIcon } from "./data-table-expand";
import { rowLevelLookup, rowLevels } from "./data-table-expand-column";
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

const QUERY = stubQuery();

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function table(page: Page<Row>, overrides: Partial<DataTableBaseProps<Row>> = {}) {
  return (
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      page={page}
      query={QUERY}
      labels={LABELS}
      expandable={{ expandedRowKeys: [] }}
      expandPlacement="column"
      {...overrides}
    />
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

const GROUP_PAGE: Row[] = [{ id: "g", name: "华东集团", children: [{ id: "g1", name: "华东一厂" }] }, { id: "c", name: "独立客户" }];
const FLAT_PAGE: Row[] = [{ id: "c2", name: "远航贸易" }, { id: "c3", name: "北辰科技" }];

describe("expandPlacement='column' — stable column across pages", () => {
  it("keeps the expand column once parent rows were seen, even on an all-flat page", async () => {
    installDesktop();
    view = await mount(table(pageOf(GROUP_PAGE)));
    expect(cellOf("c", 0).getAttribute("data-part")).toBe("expand-column");
    await view.rerender(table(pageOf(FLAT_PAGE)));
    expect(view.host.querySelector("thead th")?.getAttribute("data-part")).toBe("expand-column");
    expect(cellOf("c2", 0).getAttribute("data-part")).toBe("expand-column");
    expect(cellOf("c2", 1).textContent).toBe("远航贸易");
    // 叶子行在窄列里不画箭头、不画占位。
    expect(all("[data-part='expand-toggle'], [data-part='expand-placeholder']")).toHaveLength(0);
  });

  it("a table that never saw a parent row adds no column", async () => {
    installDesktop();
    view = await mount(table(pageOf(FLAT_PAGE)));
    await view.rerender(table(pageOf([...FLAT_PAGE])));
    expect(all("[data-part='expand-column']")).toHaveLength(0);
  });

  it("inline placement still decides per page (0.5.1 behaviour)", async () => {
    installDesktop();
    view = await mount(table(pageOf(GROUP_PAGE), { expandPlacement: "inline" }));
    expect(cellOf("c").querySelector("[data-part='expand-placeholder']")).not.toBeNull();
    await view.rerender(table(pageOf(FLAT_PAGE), { expandPlacement: "inline" }));
    expect(all("[data-part='expand-placeholder'], [data-part='expand-toggle'], .ant-table-row-indent")).toHaveLength(0);
  });
});

describe("expandPlacement='column' — toggle geometry", () => {
  it("renders the toggle without float or end margin so the column stays 32px", async () => {
    installDesktop();
    view = await mount(table(pageOf(GROUP_PAGE)));
    const toggle = cellOf("g", 0).querySelector<HTMLElement>("[data-part='expand-toggle']")!;
    const classes = Array.from(toggle.classList);
    expect(classes).not.toContain("float-start");
    expect(classes).not.toContain("me-1");
    expect(classes).toEqual(expect.arrayContaining(["align-top", "h-6", "w-6"]));
  });

  it("TableExpandIcon keeps the floating inline geometry by default", async () => {
    view = await mount(<TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable record={GROUP_PAGE[0]!} onExpand={() => undefined} />);
    const toggle = view.host.querySelector<HTMLElement>("[data-part='expand-toggle']")!;
    expect(Array.from(toggle.classList)).toEqual(expect.arrayContaining(["float-start", "me-1"]));
  });

  it("variant='column' leaf placeholder is an unfloated inline box", async () => {
    view = await mount(
      <TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable={false} record={GROUP_PAGE[1]!} onExpand={() => undefined} variant="column" />,
    );
    const placeholder = view.host.querySelector<HTMLElement>("[data-part='expand-placeholder']")!;
    expect(Array.from(placeholder.classList)).toEqual(expect.arrayContaining(["inline-block", "align-top"]));
    expect(Array.from(placeholder.classList)).not.toContain("float-start");
  });
});

describe("expandPlacement='column' — lazy children loaded in place", () => {
  it("indents children assigned onto an existing parent without a new rows array", async () => {
    installDesktop();
    const lazy: Row = { id: "lazy", name: "远航贸易集团", children: [] };
    const page = pageOf([lazy, { id: "c", name: "独立客户" }]);
    view = await mount(table(page, { expandable: { expandedRowKeys: ["lazy"] } }));
    lazy.children = [{ id: "l1", name: "远航华南分公司", children: [{ id: "l11", name: "广州办" }] }];
    await view.rerender(table(page, { expandable: { expandedRowKeys: ["lazy", "l1"] } }));
    const content = (key: string) => cellOf(key, 1).querySelector<HTMLElement>("[data-part='expand-column-content']");
    expect(content("l1")?.getAttribute("data-level")).toBe("1");
    expect(content("l1")?.style.paddingInlineStart).toBe("16px");
    expect(content("l11")?.style.paddingInlineStart).toBe("32px");
  });

  it("rowLevelLookup rescans once on a miss and treats unknown records as top level", () => {
    const parent: Row = { id: "p", name: "父", children: [] };
    const rows = [parent];
    const levels = rowLevels(rows, undefined);
    const child: Row = { id: "k", name: "子" };
    parent.children = [child];
    const levelOf = rowLevelLookup(levels, rows, undefined);
    expect(levelOf(parent)).toBe(0);
    expect(levelOf(child)).toBe(1);
    expect(levels.get(child)).toBe(1);
    expect(levelOf({ id: "x", name: "外" })).toBe(0);
  });
});
