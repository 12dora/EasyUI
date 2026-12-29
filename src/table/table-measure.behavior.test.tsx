// @vitest-environment happy-dom
/**
 * User risk: 缺省 `TABLE_SCROLL`(`x: "max-content"`)让 antd 6 在 tbody 里渲染一条隐藏测宽行,
 * 把整个表头标题再渲染一遍 —— 检索 / 筛选 / 日期图标的 `data-test-id` 出现两次,宿主的
 * Playwright `getByTestId` 在严格模式下直接报错;测宽行里的筛选触发器还能拿焦点。
 * 三个表格组件都要保证:每个表头 testId 只出现一次(在真表头里),测宽行里没有 testId、
 * 没有可交互部件,但图标照样占位(列宽不变)。
 */
import type { ColumnsType } from "antd/es/table";
import type { ComponentProps, ReactNode, Ref } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable } from "./data-table";
import { DataTableShell } from "./data-table-shell";
import { dateRangeColumn } from "./date-range-column";
import { clientSearchColumn, filterColumn, searchColumn, sortColumn, type MobileColumn } from "./table-columns";
import { measureSafeComponents } from "./table-measure";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  status: string;
  day: string;
}

const ROWS: Row[] = [{ id: "r1", name: "华东区续约", status: "active", day: "2026-10-01" }];
const HEADER_IDS = ["q-search-icon", "status-filter-icon", "from-range-icon", "host-title"];
const INTERACTIVE = "button, a[href], input, select, textarea, [tabindex], [role='button'], [data-test-id]";

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: ["q", "status", "from", "to"] });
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

/** 宿主标题里自带 testId 的列 + 三种 EasyUI 表头图标 + 排序。 */
function columnsOf(table: TableQuery): ColumnsType<Row> {
  const name: MobileColumn<Row> = { title: <span data-test-id="host-title">名称</span>, dataIndex: "name", width: 160 };
  return [
    sortColumn(searchColumn(name, { param: "q", query: table.query }), "name", table.query),
    filterColumn<Row>(
      { title: "状态", dataIndex: "status", width: 120 },
      { param: "status", query: table.query, options: [{ text: "有效", value: "active" }] },
    ),
    dateRangeColumn<Row>({ title: "日期", dataIndex: "day", width: 140 }, { fromKey: "from", toKey: "to", table }),
  ];
}

function measureRowOf(host: ParentNode): HTMLElement {
  const row = host.querySelector<HTMLElement>("tbody > tr.ant-table-measure-row");
  if (!row) throw new Error("measure row not rendered");
  return row;
}

function expectQuietMeasureRow(host: ParentNode): void {
  for (const id of HEADER_IDS) {
    const matches = host.querySelectorAll(`[data-test-id='${id}']`);
    expect(matches, id).toHaveLength(1);
    expect(matches[0]!.closest("thead"), id).not.toBeNull();
  }
  const row = measureRowOf(host);
  expect(row.hasAttribute("inert")).toBe(true);
  expect(row.querySelectorAll(INTERACTIVE)).toHaveLength(0);
  // 图标仍占位:三个装饰列各有一个 EasyUI 字形(`size-3`),且对读屏隐藏、不带名字。
  const glyphs = row.querySelectorAll("svg.size-3");
  expect(glyphs).toHaveLength(3);
  for (const glyph of glyphs) {
    expect(glyph.hasAttribute("aria-label")).toBe(false);
    expect(glyph.getAttribute("aria-hidden")).toBe("true");
  }
  // 真表头里的图标照旧带读屏名字。
  const headerIcon = host.querySelector("thead [data-test-id='q-search-icon'] svg");
  expect(headerIcon?.getAttribute("aria-label")).toBeTruthy();
}

function HostBody({ ref, ...props }: ComponentProps<"tbody"> & { ref?: Ref<HTMLTableSectionElement> }) {
  return <tbody ref={ref} data-host-body="true" {...props} />;
}

async function render(node: ReactNode): Promise<HTMLElement> {
  view = await mount(<>{node}</>);
  return view.host;
}

describe("table measure row", () => {
  it("DataTable keeps header testIds unique and the measure copy inert", async () => {
    const table = stubQuery();
    const host = await render(
      <DataTable<Row>
        testId="list"
        rowKey="id"
        columns={columnsOf(table)}
        page={{ items: ROWS, page: 1, pageSize: 20, total: 1 }}
        query={table}
      />,
    );
    expectQuietMeasureRow(host);
  });

  it("ClientTable does the same", async () => {
    const table = stubQuery();
    const columns = columnsOf(table);
    columns[0] = clientSearchColumn<Row>(
      { title: <span data-test-id="host-title">名称</span>, dataIndex: "name", width: 160 },
      { param: "q", value: "" },
    );
    const host = await render(<ClientTable<Row> testId="list" rowKey="id" columns={columns} rows={ROWS} />);
    expectQuietMeasureRow(host);
  });

  it("DataTableShell keeps a host body wrapper and still quiets the measure row", async () => {
    const table = stubQuery();
    const host = await render(
      <DataTableShell<Row>
        testId="list"
        rowKey="id"
        columns={columnsOf(table)}
        dataSource={ROWS}
        antdProps={{ components: { body: { wrapper: HostBody } } }}
      />,
    );
    expect(host.querySelector("tbody[data-host-body='true']")).not.toBeNull();
    expectQuietMeasureRow(host);
  });
});

/** 不把 ref 接到元素上的宿主 wrapper(提交后那一步做不了,应当开发期提示)。 */
function NoRefBody({ ref: _ref, ...props }: ComponentProps<"tbody"> & { ref?: Ref<HTMLTableSectionElement> }) {
  return <tbody data-no-ref="true" {...props} />;
}

function dataTable(table: TableQuery, columns: ColumnsType<Row>, rows: Row[]) {
  return (
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={columns}
      page={{ items: rows, page: 1, pageSize: 20, total: rows.length }}
      query={table}
    />
  );
}

describe("measure row detection against the installed antd", () => {
  // antd / rc-table 升级若改了测宽行的位置、类名或 `MeasureRow` 的 props,这里先红。
  it("finds rc-table's measure row as the first tbody child and quiets it at render time", async () => {
    const table = stubQuery();
    const host = await render(dataTable(table, columnsOf(table), ROWS));
    const body = host.querySelector("tbody")!;
    const first = body.firstElementChild as HTMLElement;
    expect(first.tagName).toBe("TR");
    expect(first.getAttribute("aria-hidden")).toBe("true");
    expect(first.className).toMatch(/-measure-row\b/);
    expect(first.hasAttribute("inert")).toBe(true);
    // 渲染期那一步生效(Context 套中了 MeasureRow):EasyUI 图标的副本是 aria-hidden 的裸 span。
    const copies = first.querySelectorAll("span[aria-hidden='true'] > svg.size-3");
    expect(copies).toHaveLength(3);
  });
});

describe("measure row over time", () => {
  it("stays clean after re-rendering with changed columns and data", async () => {
    const table = stubQuery();
    const host = await render(dataTable(table, columnsOf(table), ROWS));
    const extra: ColumnsType<Row> = [{ title: <span data-test-id="extra-title">附加</span>, dataIndex: "id", width: 80 }];
    const rows = [...ROWS, { id: "r2", name: "华南区新签", status: "active", day: "2026-10-02" }];
    await view!.rerender(dataTable(table, [...columnsOf(table).reverse(), ...extra], rows));
    expectQuietMeasureRow(host);
    expect(host.querySelectorAll("[data-test-id='extra-title']")).toHaveLength(1);
  });

  it("strips testIds and focus written into the measure row later", async () => {
    const table = stubQuery();
    const host = await render(dataTable(table, columnsOf(table), ROWS));
    const row = measureRowOf(host);
    const late = document.createElement("span");
    late.setAttribute("data-test-id", "late-child");
    late.setAttribute("tabindex", "0");
    late.setAttribute("role", "button");
    row.querySelector("td")!.appendChild(late);
    row.querySelector("td span")!.setAttribute("data-test-id", "late-attr");
    await settle();
    expect(row.querySelectorAll(INTERACTIVE)).toHaveLength(0);
  });

  it("keeps the header testIds of a table nested in an expanded row", async () => {
    const table = stubQuery();
    const inner = (
      <ClientTable<Row>
        testId="inner"
        rowKey="id"
        columns={[clientSearchColumn<Row>({ title: "内层", dataIndex: "name", width: 120 }, { param: "iq", value: "" })]}
        rows={ROWS}
      />
    );
    const host = await render(
      <DataTableShell<Row>
        testId="list"
        rowKey="id"
        columns={columnsOf(table)}
        dataSource={ROWS}
        expandable={{ expandedRowRender: () => inner, expandedRowKeys: ["r1"] }}
      />,
    );
    const icons = host.querySelectorAll("[data-test-id='iq-search-icon']");
    expect(icons).toHaveLength(1);
    expect(icons[0]!.closest("thead")).not.toBeNull();
    expect(icons[0]!.getAttribute("data-active")).toBe("false");
    expectQuietMeasureRow(host);
  });

  it("warns once in development when a host body wrapper drops the ref", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const table = stubQuery();
      const shell = (
        <DataTableShell<Row>
          testId="list"
          rowKey="id"
          columns={columnsOf(table)}
          dataSource={ROWS}
          antdProps={{ components: { body: { wrapper: NoRefBody } } }}
        />
      );
      const host = await render(shell);
      await view!.rerender(shell);
      expect(host.querySelector("tbody[data-no-ref='true']")).not.toBeNull();
      const refWarnings = warn.mock.calls.filter(([message]) => String(message).includes("ref"));
      expect(refWarnings).toHaveLength(1);
    } finally {
      warn.mockRestore();
    }
  });
});

describe("measureSafeComponents", () => {
  it("adds a body wrapper, stays stable for the same host wrapper and is idempotent", () => {
    const plain = measureSafeComponents<Row>(undefined);
    expect(plain?.body).toMatchObject({ wrapper: expect.any(Function) });
    const wrapped = measureSafeComponents<Row>({ body: { wrapper: HostBody, row: "tr" } });
    const again = measureSafeComponents<Row>({ body: { wrapper: HostBody } });
    const bodyOf = (value: typeof wrapped) => value?.body as { wrapper?: unknown; row?: unknown };
    expect(bodyOf(wrapped).wrapper).not.toBe(HostBody);
    expect(bodyOf(wrapped).wrapper).toBe(bodyOf(again).wrapper);
    expect(bodyOf(wrapped).row).toBe("tr");
    expect(measureSafeComponents(wrapped)).toBe(wrapped);
  });

  it("leaves a custom scroll body (function) untouched", () => {
    const body = () => null;
    const components = { body };
    expect(measureSafeComponents<Row>(components)).toBe(components);
  });
});
