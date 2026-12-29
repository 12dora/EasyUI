// @vitest-environment happy-dom
/**
 * User risk: 窄屏上表格横向滚动,但右侧还有列这件事看不出来 —— 用户以为表格到此为止,
 * 漏看金额与操作列。滚动状态由 antd 自己维护(`.ant-table-fix-start|end-shadow-show`),
 * `table.css` 只在 `.eui-table` 根节点下加强;所以三个表格组件都必须带这个根类,
 * `scrollShadow={false}` 加修饰类关掉渐隐,且不再往 DOM 写任何自测的滚动属性。
 * 不给 `scroll` 时要默认横向滚动,否则固定列压住内容。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { BUTTON_LABEL_CAP_CLASS } from "../primitives/button-classes";
import { DataTableShell, TABLE_ROOT_CLASS, tableRootClassName } from "./data-table-shell";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];
const ROWS: Row[] = [{ id: "r1", name: "华东区续约" }];
const FLAT = "eui-table--flat-edges";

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

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function rootOf(): HTMLElement {
  const root = view!.host.querySelector<HTMLElement>("[data-test-id='list']");
  if (!root) throw new Error("table root not rendered");
  return root;
}

async function renderShell(props: { scrollShadow?: boolean; scroll?: { x?: number | string } } = {}) {
  view = await mount(
    <DataTableShell<Row> columns={COLUMNS} dataSource={ROWS} rowKey="id" testId="list" {...props} />,
  );
  return rootOf();
}

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: ["q"] });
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

async function renderDataTable(scrollShadow?: boolean) {
  view = await mount(
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      page={{ items: ROWS, page: 1, pageSize: 20, total: 1 }}
      query={stubQuery()}
      labels={LABELS}
      scrollShadow={scrollShadow}
    />,
  );
  return rootOf();
}

async function renderClientTable(scrollShadow?: boolean) {
  view = await mount(
    <ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} scrollShadow={scrollShadow} />,
  );
  return rootOf();
}

function expectNoScrollAttributes(root: HTMLElement): void {
  expect(root.hasAttribute("data-scroll-start")).toBe(false);
  expect(root.hasAttribute("data-scroll-end")).toBe(false);
}

describe("tableRootClassName", () => {
  it("is the scope class by default and adds the flat-edge modifier only for false", () => {
    expect(tableRootClassName(undefined)).toBe(`${TABLE_ROOT_CLASS} ${BUTTON_LABEL_CAP_CLASS}`);
    expect(tableRootClassName(true)).toBe(`${TABLE_ROOT_CLASS} ${BUTTON_LABEL_CAP_CLASS}`);
    expect(tableRootClassName(false)).toBe(`${TABLE_ROOT_CLASS} ${FLAT} ${BUTTON_LABEL_CAP_CLASS}`);
  });
});

describe.each([
  ["DataTableShell", (scrollShadow?: boolean) => renderShell({ scrollShadow })],
  ["DataTable", renderDataTable],
  ["ClientTable", renderClientTable],
] as const)("%s scroll shadow", (_name, render) => {
  it("carries the EasyUI root class without the modifier by default", async () => {
    const root = await render();
    expect(root.classList.contains(TABLE_ROOT_CLASS)).toBe(true);
    expect(root.classList.contains(FLAT)).toBe(false);
    expectNoScrollAttributes(root);
  });

  it("scrollShadow={false} keeps the root class and adds the flat-edge modifier", async () => {
    const root = await render(false);
    expect(root.classList.contains(TABLE_ROOT_CLASS)).toBe(true);
    expect(root.classList.contains(FLAT)).toBe(true);
    expectNoScrollAttributes(root);
  });
});

describe("DataTableShell default scroll", () => {
  it("defaults to TABLE_SCROLL (max-content) when scroll is omitted", async () => {
    const root = await renderShell();
    expect(root.querySelector<HTMLElement>("table")?.style.width).toBe("max-content");
  });

  it("the caller's scroll wins", async () => {
    const root = await renderShell({ scroll: { x: 1200 } });
    expect(root.querySelector<HTMLElement>("table")?.style.width).toBe("1200px");
  });
});
