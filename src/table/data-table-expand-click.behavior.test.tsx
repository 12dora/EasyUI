// @vitest-environment happy-dom
/**
 * User risk:树形表的展开箭头只有 16px 左右,手指和鼠标都很难点中;分组行要像成熟树表那样点行就展开 / 收起,
 * 行内的链接 / 按钮仍各管各的。这里钉住:24px 按钮 + 16px 箭头、展开列整格可点、
 * `expandable.toggleOnRowClick`(桌面表格与手机卡片)点行切换、控件与宿主 `preventDefault` 不触发。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { DataTable, type DataTableBaseProps, type DataTableLabels } from "./data-table";
import { EXPAND_COLUMN_WIDTH } from "./data-table-expand-column";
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

const PAGE: Page<Row> = {
  items: [
    { id: "a", name: "华东集团", children: [{ id: "a1", name: "华东一厂" }] },
    { id: "b", name: "南方集团", children: [] },
    { id: "c", name: "独立客户" },
  ],
  page: 1,
  pageSize: 20,
  total: 3,
};

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name" },
  {
    title: "操作",
    key: "ops",
    render: (_value, row) => (
      <span>
        <a href={`#${row.id}`} data-test-id={`link-${row.id}`}>
          进入
        </a>
        <button type="button" data-test-id={`btn-${row.id}`}>
          编辑
        </button>
        <span data-row-click="ignore" data-test-id={`ignored-${row.id}`}>
          备注
        </span>
      </span>
    ),
  },
];

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

function installViewport(phone: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query.includes("not all and (min-width: 48rem)"),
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

let view: MountedView | null = null;
let expanded: [boolean, string][] = [];

afterEach(async () => {
  await view?.unmount();
  view = null;
  expanded = [];
  window.getSelection()?.removeAllRanges();
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

type Overrides = Partial<DataTableBaseProps<Row>>;

async function renderTable(phone: boolean, overrides: Overrides = {}) {
  installViewport(phone);
  view = await mount(
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      page={PAGE}
      query={stubQuery()}
      labels={LABELS}
      expandable={{
        expandedRowKeys: ["a"],
        onExpand: (open, record) => expanded.push([open, record.id]),
        toggleOnRowClick: true,
      }}
      {...overrides}
    />,
  );
}

function one(selector: string): HTMLElement {
  const element = view!.host.querySelector<HTMLElement>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

const rowOf = (key: string) => one(`tr[data-row-key='${key}']`);
const cardOf = (key: string) => one(`[data-test-id='list-cards-card'][data-row-key='${key}']`);

describe("expand toggle size", () => {
  it("draws a 24px button around a 16px chevron; leaves get a placeholder of the same box", async () => {
    await renderTable(false);
    const toggle = rowOf("a").querySelector<HTMLElement>("[data-part='expand-toggle']")!;
    expect(Array.from(toggle.classList)).toEqual(expect.arrayContaining(["h-6", "w-6", "easy-hit"]));
    const glyph = toggle.querySelector("svg")!;
    expect(glyph.getAttribute("width")).toBe("16");
    expect(glyph.getAttribute("class")).not.toContain("size-3");
    const placeholder = rowOf("c").querySelector<HTMLElement>("[data-part='expand-placeholder']")!;
    expect(Array.from(placeholder.classList)).toEqual(expect.arrayContaining(["h-6", "w-6"]));
  });

  it("keeps the dedicated column at 32px (24px button + 4px padding each side)", () => {
    expect(EXPAND_COLUMN_WIDTH).toBe(32);
  });
});

describe("expandPlacement='column' — whole cell toggles", () => {
  const column: Overrides = { expandPlacement: "column" };

  it("clicking the cell around the toggle expands / collapses through the same path as the button", async () => {
    await renderTable(false, { ...column, expandable: { expandedRowKeys: ["a"], onExpand: (open, record) => expanded.push([open, record.id]) } });
    const cell = (key: string) => rowOf(key).querySelector<HTMLElement>("td.eui-expand-column")!;
    await click(cell("a"));
    await click(cell("b"));
    await click(cell("b").querySelector("[data-part='expand-toggle']")!);
    expect(expanded).toEqual([[false, "a"], [true, "b"], [true, "b"]]);
  });

  it("a leaf's empty expand cell does nothing and the click does not reach the row", async () => {
    const onClick = vi.fn();
    await renderTable(false, { ...column, onRow: () => ({ onClick }) });
    await click(rowOf("c").querySelector("td.eui-expand-column")!);
    expect(expanded).toEqual([]);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("a cell click on a toggle does not also reach the row (no open-then-close)", async () => {
    const onClick = vi.fn();
    await renderTable(false, { ...column, onRow: () => ({ onClick }) });
    await click(rowOf("a").querySelector("td.eui-expand-column")!);
    expect(expanded).toEqual([[false, "a"]]);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("toggleOnRowClick — desktop rows", () => {
  it("clicking an expandable row toggles it; leaves do nothing", async () => {
    await renderTable(false);
    await click(rowOf("a").querySelector("td")!);
    await click(rowOf("b").querySelector("td")!);
    await click(rowOf("c").querySelector("td")!);
    expect(expanded).toEqual([[false, "a"], [true, "b"]]);
  });

  it("only rows that toggle get the pointer cursor", async () => {
    await renderTable(false);
    expect(rowOf("a").className).toContain("cursor-pointer");
    expect(rowOf("b").className).toContain("cursor-pointer");
    expect(rowOf("c").className).not.toContain("cursor-pointer");
  });

  it("is on by default when there is no row action; explicit toggleOnRowClick={false} opts out", async () => {
    await renderTable(false, { expandable: { expandedRowKeys: ["a"], onExpand: (open, record) => expanded.push([open, record.id]) } });
    expect(rowOf("a").className).toContain("cursor-pointer");
    expect(rowOf("c").className).not.toContain("cursor-pointer");
    await click(rowOf("a").querySelector("td")!);
    expect(expanded).toEqual([[false, "a"]]);
    expanded = [];
    await view!.unmount();
    await renderTable(false, {
      expandable: { expandedRowKeys: ["a"], onExpand: (open, record) => expanded.push([open, record.id]), toggleOnRowClick: false },
    });
    await click(rowOf("a").querySelector("td")!);
    expect(expanded).toEqual([]);
    expect(rowOf("a").className).not.toContain("cursor-pointer");
  });

  it("a function option picks the rows", async () => {
    await renderTable(false, {
      expandable: { expandedRowKeys: ["a"], onExpand: (open, record) => expanded.push([open, record.id]), toggleOnRowClick: (row) => row.id === "b" },
    });
    await click(rowOf("a").querySelector("td")!);
    await click(rowOf("b").querySelector("td")!);
    expect(expanded).toEqual([[true, "b"]]);
    expect(rowOf("a").className).not.toContain("cursor-pointer");
  });

  it("links, buttons and data-row-click='ignore' inside the row keep their own meaning", async () => {
    await renderTable(false);
    for (const id of ["link-a", "btn-a", "ignored-a", "link-b"]) await click(one(`[data-test-id='${id}']`));
    expect(expanded).toEqual([]);
  });

  it("a text selection (drag-select) does not toggle", async () => {
    await renderTable(false);
    const text = rowOf("a").querySelector("td")!;
    const range = document.createRange();
    range.selectNodeContents(text);
    window.getSelection()?.addRange(range);
    await click(text);
    expect(expanded).toEqual([]);
  });

  it("calls the host onRow.onClick first; preventDefault there stops the toggle", async () => {
    const order: string[] = [];
    await renderTable(false, {
      onRow: (row) => ({
        onClick: (event) => {
          order.push(`host-${row.id}`);
          if (row.id === "b") event.preventDefault();
        },
      }),
    });
    await click(rowOf("a").querySelector("td")!);
    await click(rowOf("b").querySelector("td")!);
    expect(order).toEqual(["host-a", "host-b"]);
    expect(expanded).toEqual([[false, "a"]]);
  });
});

describe("toggleOnRowClick — phone cards", () => {
  it("tapping a parent card toggles its children; leaf cards and controls inside the card do not", async () => {
    await renderTable(true);
    await click(cardOf("a"));
    await click(cardOf("b"));
    await click(cardOf("c"));
    await click(one("[data-test-id='link-a']"));
    expect(expanded).toEqual([[false, "a"], [true, "b"]]);
  });

  it("a parent card carries the pointer cursor, a leaf card does not; host preventDefault stops the tap", async () => {
    await renderTable(true, { onRow: (row) => ({ onClick: (event) => (row.id === "b" ? event.preventDefault() : undefined) }) });
    expect(cardOf("a").className).toContain("cursor-pointer");
    expect(cardOf("c").className).not.toContain("cursor-pointer");
    await click(cardOf("b"));
    expect(expanded).toEqual([]);
  });
});
