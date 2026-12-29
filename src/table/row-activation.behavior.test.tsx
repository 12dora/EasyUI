// @vitest-environment happy-dom
/**
 * User risk: 列表行是「点进详情」的入口。宿主各自在 onRow 里拼 `router.push`,结果键盘进不去、
 * ⌘/Ctrl/中键不能新标签页打开、点行内按钮也被带着跳走、手机卡片上整行点了没反应(卡片丢了 onRow)。
 * 这里钉住 `rowHref` / `onRowActivate` 在 DataTable / ClientTable / DataTableShell / 卡片上同一套手感。
 */
import { InputNumber, Select, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { EasyRouterProvider } from "../router";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableBaseProps, type DataTableLabels } from "./data-table";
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
};

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "a", name: "甲公司" },
  { id: "b", name: "乙公司" },
];

const COLUMNS: ColumnsType<Row> = [
  { title: "名称", dataIndex: "name", key: "name" },
  {
    title: "操作",
    key: "actions",
    fixed: "right",
    render: (_value: unknown, row: Row) => (
      <button type="button" data-test-id={`edit-${row.id}`}>
        编辑
      </button>
    ),
  },
];

const PAGE: Page<Row> = { items: ROWS, page: 1, pageSize: 20, total: 2 };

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

const hrefOf = (row: Row) => `/customers/${row.id}`;

let view: MountedView | null = null;
let navigate = vi.fn();
let openSpy = vi.fn();

beforeEach(() => {
  navigate = vi.fn();
  openSpy = vi.fn();
  vi.spyOn(window, "open").mockImplementation(((...args: unknown[]) => {
    openSpy(...args);
    return null;
  }) as typeof window.open);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

/** 强制形态(不依赖视口):`compact` = 卡片。 */
async function render(node: ReactNode, compact = false): Promise<HTMLElement> {
  view = await mount(
    <EasyRouterProvider router={{ navigate }}>
      <CompactLayoutProvider compact={compact}>{node}</CompactLayoutProvider>
    </EasyRouterProvider>,
  );
  return view.host;
}

function rowOf(host: HTMLElement, key: string): HTMLElement {
  const row = host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`) ?? host.querySelector<HTMLElement>(`li[data-row-key='${key}']`);
  if (!row) throw new Error(`Missing row ${key}`);
  return row;
}

async function fire(element: Element, event: Event): Promise<void> {
  await act(async () => {
    element.dispatchEvent(event);
  });
}

const clickOn = (element: Element, init: MouseEventInit = {}) => fire(element, new MouseEvent("click", { bubbles: true, button: 0, ...init }));
const enterOn = (element: Element, init: KeyboardEventInit = {}) => fire(element, new KeyboardEvent("keydown", { key: "Enter", bubbles: true, ...init }));

function dataTable(extra: Partial<DataTableBaseProps<Row>> = {}) {
  return <DataTable<Row> testId="list" rowKey="id" columns={COLUMNS} page={PAGE} query={stubQuery()} labels={LABELS} rowHref={hrefOf} {...extra} />;
}

describe("DataTable rowHref", () => {
  it("行可聚焦、带指针与聚焦环;普通点击走路由 navigate", async () => {
    const host = await render(dataTable());
    const row = rowOf(host, "a");
    expect(row.getAttribute("tabindex")).toBe("0");
    expect(row.getAttribute("data-activatable")).toBe("true");
    expect(row.className).toContain("cursor-pointer");
    expect(row.className).toContain("focus-visible:outline-2");
    await clickOn(row.querySelector("td")!);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("⌘ / Ctrl / Shift 点击与中键在新标签页打开,不调路由", async () => {
    const host = await render(dataTable());
    const cell = rowOf(host, "b").querySelector("td")!;
    await clickOn(cell, { ctrlKey: true });
    await clickOn(cell, { metaKey: true });
    await clickOn(cell, { shiftKey: true });
    await fire(cell, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(openSpy).toHaveBeenCalledTimes(4);
    expect(openSpy).toHaveBeenCalledWith("/customers/b", "_blank", "noopener");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("回车激活;⌘/Ctrl + 回车新标签页;焦点在行内按钮上的回车不算", async () => {
    const host = await render(dataTable());
    const row = rowOf(host, "a");
    await enterOn(row);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
    await enterOn(row, { ctrlKey: true });
    expect(openSpy).toHaveBeenCalledWith("/customers/a", "_blank", "noopener");
    await enterOn(host.querySelector("[data-test-id='edit-a']")!);
    expect(navigate).toHaveBeenCalledTimes(1);
  });

  it("点行内按钮 / 链接不触发整行跳转", async () => {
    const host = await render(dataTable());
    await clickOn(host.querySelector("[data-test-id='edit-a']")!);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("onRowActivate 先于跳转被调用;preventDefault 拦下跳转", async () => {
    const seen: string[] = [];
    const host = await render(
      dataTable({
        onRowActivate: (row, event) => {
          seen.push(row.id);
          if (row.id === "b") event.preventDefault();
        },
      }),
    );
    await clickOn(rowOf(host, "a").querySelector("td")!);
    await clickOn(rowOf(host, "b").querySelector("td")!);
    expect(seen).toEqual(["a", "b"]);
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
  });

  it("宿主 onRow 照旧生效,与行激活叠加", async () => {
    const clicked: string[] = [];
    const host = await render(dataTable({ onRow: (row) => ({ onClick: () => clicked.push(row.id), className: "host-row" }) }));
    const row = rowOf(host, "a");
    expect(row.className).toContain("host-row");
    await clickOn(row.querySelector("td")!);
    expect(clicked).toEqual(["a"]);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
  });

  it("rowHref 返回 undefined 的行只调 onRowActivate", async () => {
    const activate = vi.fn();
    const host = await render(dataTable({ rowHref: (row) => (row.id === "a" ? undefined : hrefOf(row)), onRowActivate: activate }));
    await clickOn(rowOf(host, "a").querySelector("td")!);
    expect(activate).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
  });

  it("有地址的行读作「链接」但仍是表格行;只有 onRowActivate 的行不冒充链接;空格不激活", async () => {
    const host = await render(dataTable({ rowHref: (row) => (row.id === "a" ? hrefOf(row) : undefined), onRowActivate: vi.fn() }));
    const linked = rowOf(host, "a");
    expect(linked.getAttribute("aria-roledescription")).toBe("链接");
    expect(linked.getAttribute("role")).not.toBe("link");
    expect(rowOf(host, "b").hasAttribute("aria-roledescription")).toBe(false);
    await fire(linked, new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("两者都不给时行上不加任何东西(与旧行为一致)", async () => {
    const host = await render(dataTable({ rowHref: undefined }));
    const row = rowOf(host, "a");
    expect(row.hasAttribute("tabindex")).toBe(false);
    expect(row.hasAttribute("data-activatable")).toBe(false);
  });
});

describe("卡片形态同样激活", () => {
  it("DataTable 卡片:点卡片跳转,点卡片里的按钮不跳", async () => {
    const host = await render(dataTable(), true);
    const card = rowOf(host, "a");
    expect(card.tagName).toBe("LI");
    expect(card.getAttribute("tabindex")).toBe("0");
    await clickOn(card);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
    await clickOn(host.querySelector("[data-test-id='edit-b']")!);
    expect(navigate).toHaveBeenCalledTimes(1);
    await enterOn(rowOf(host, "b"));
    expect(navigate).toHaveBeenLastCalledWith("/customers/b");
  });

  it("ClientTable 卡片不再丢 onRow", async () => {
    const clicked: string[] = [];
    const host = await render(
      <ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} rows={ROWS} labels={LABELS} onRow={(row) => ({ onClick: () => clicked.push(row.id), className: "host-card" })} />,
      true,
    );
    const card = rowOf(host, "b");
    expect(card.className).toContain("paper-card");
    expect(card.className).toContain("host-card");
    await clickOn(card);
    expect(clicked).toEqual(["b"]);
  });
});

describe("ClientTable / DataTableShell", () => {
  it("ClientTable:onRow 透传 + rowHref", async () => {
    const clicked: string[] = [];
    const host = await render(
      <ClientTable<Row>
        testId="list"
        rowKey="id"
        columns={COLUMNS}
        rows={ROWS}
        labels={LABELS}
        rowHref={hrefOf}
        onRow={(row) => ({ onDoubleClick: () => clicked.push(row.id) })}
      />,
    );
    const row = rowOf(host, "a");
    await fire(row.querySelector("td")!, new MouseEvent("dblclick", { bubbles: true }));
    expect(clicked).toEqual(["a"]);
    await clickOn(row.querySelector("td")!);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
  });

  it("DataTableShell:rowHref + onRowActivate", async () => {
    const activate = vi.fn();
    const host = await render(
      <DataTableShell<Row> testId="shell" rowKey="id" columns={COLUMNS} dataSource={ROWS} rowHref={hrefOf} onRowActivate={activate} />,
    );
    await clickOn(rowOf(host, "b").querySelector("td")!);
    expect(activate).toHaveBeenCalledWith(ROWS[1], expect.anything());
    expect(navigate).toHaveBeenCalledWith("/customers/b");
  });
});

/** 行内的 antd 控件:子节点(箭头、取值层、关闭图标)没有 role,也不能被当成点行。 */
const CONTROL_COLUMNS: ColumnsType<Row> = [
  { title: "名称", dataIndex: "name", key: "name" },
  {
    title: "控件",
    key: "controls",
    render: (_value: unknown, row: Row) => (
      <div data-test-id={`controls-${row.id}`}>
        <Select size="small" value="x" options={[{ value: "x", label: "选项" }]} />
        <InputNumber size="small" value={1} />
        <Tag closable>标签</Tag>
        <span tabIndex={0} data-test-id={`focusable-${row.id}`}>
          自定义
        </span>
        <span role="combobox" aria-expanded="false" aria-controls="none" data-test-id={`combo-${row.id}`}>
          组合
        </span>
      </div>
    ),
  },
];

function controlTargets(host: HTMLElement, id: string): Element[] {
  const scope = host.querySelector(`[data-test-id='controls-${id}']`)!;
  const select = scope.querySelector(".ant-select")!;
  return [
    select.querySelector(".ant-select-arrow, .ant-select-suffix") ?? select,
    select.querySelector(".ant-select-selection-item, .ant-select-content") ?? select,
    scope.querySelector(".ant-input-number")!,
    scope.querySelector(".ant-tag-close-icon") ?? scope.querySelector(".ant-tag")!,
    scope.querySelector(`[data-test-id='focusable-${id}']`)!,
    scope.querySelector(`[data-test-id='combo-${id}']`)!,
  ];
}

describe("行内 antd 控件 / 可聚焦元素不触发整行跳转", () => {
  it.each([
    ["表格", false],
    ["卡片", true],
  ] as const)("%s形态", async (_label, compact) => {
    const host = await render(
      <DataTable<Row> testId="list" rowKey="id" columns={CONTROL_COLUMNS} page={PAGE} query={stubQuery()} labels={LABELS} rowHref={hrefOf} />,
      compact,
    );
    for (const target of controlTargets(host, "a")) {
      await clickOn(target);
    }
    expect(navigate).not.toHaveBeenCalled();
    // 控件之外的地方照常跳转(行本身也有 tabindex,不能被当成控件)。
    const plain = compact ? rowOf(host, "a") : rowOf(host, "a").querySelector("td")!;
    await clickOn(plain);
    expect(navigate).toHaveBeenCalledWith("/customers/a");
  });
});
