// @vitest-environment happy-dom
/**
 * User risk(宿主反馈):展开列版式里箭头与名称分处两格,读屏只念「展开」,听不出是哪一行;
 * 手机卡片也没法单独给卡片加类。这里钉住:`expandToggleLabel` 按行给名字(inline / column、
 * 手机卡片都生效),不给时仍是 `labels.expandRow` / `collapseRow`;
 * `cardClassName` 从 `DataTable` / `ClientTable` 一路传到卡片根上;`./table` 入口导出展开零件。
 */
import { Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import { DataTable, type DataTableBaseProps, type DataTableLabels } from "./data-table";
import { TableExpandIcon } from "./data-table-expand";
import { ExpandCellContent } from "./data-table-expand-cell";
import { ExpandColumnContent } from "./data-table-expand-column";
import * as tableEntry from "./index";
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

const ROWS: Row[] = [
  { id: "g", name: "华东集团", children: [{ id: "g1", name: "华东一厂" }] },
  { id: "lazy", name: "远航贸易集团", children: [] },
  { id: "c", name: "独立客户" },
];

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name" },
  { title: "编号", dataIndex: "id", key: "id" },
];

const toggleLabel = (row: Row, open: boolean) => `${open ? "收起" : "展开"} ${row.name}`;

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

/** `phone` 时只让手机断点命中;antd 的 min-width 断点一律不命中。 */
function installViewport(phone: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      matches: phone && query === PHONE_MEDIA_QUERY,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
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

type DataTableOverrides = Partial<DataTableBaseProps<Row>>;

async function renderDataTable(overrides: DataTableOverrides = {}, phone = false) {
  installViewport(phone);
  view = await mount(
    <DataTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      page={pageOf(ROWS)}
      query={stubQuery()}
      labels={LABELS}
      expandable={{ expandedRowKeys: ["g"] }}
      {...overrides}
    />,
  );
}

type ClientTableOverrides = Partial<ClientTableBaseProps<Row>>;

async function renderClientTable(overrides: ClientTableOverrides = {}, phone = false) {
  installViewport(phone);
  view = await mount(
    <ClientTable<Row>
      testId="list"
      rowKey="id"
      columns={COLUMNS}
      rows={ROWS}
      labels={LABELS}
      expandable={{ expandedRowKeys: ["g"] }}
      {...overrides}
    />,
  );
}

function toggleOf(key: string): HTMLElement {
  const node = view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}'] [data-part='expand-toggle']`);
  if (!node) throw new Error(`no toggle ${key}`);
  return node;
}

function card(key: string): HTMLElement {
  const node = view!.host.querySelector<HTMLElement>(`[data-test-id='list-cards-card'][data-row-key='${key}']`);
  if (!node) throw new Error(`no card ${key}`);
  return node;
}

function cardToggleOf(key: string): HTMLElement {
  const node = card(key).querySelector<HTMLElement>("[data-part='expand-toggle']");
  if (!node) throw new Error(`no card toggle ${key}`);
  return node;
}

describe("expandToggleLabel — DataTable", () => {
  it("keeps the fixed labels when not given", async () => {
    await renderDataTable();
    expect(toggleOf("g").getAttribute("aria-label")).toBe("收起");
    expect(toggleOf("lazy").getAttribute("aria-label")).toBe("展开");
  });

  it("names the row in the inline layout", async () => {
    await renderDataTable({ expandToggleLabel: toggleLabel });
    expect(toggleOf("g").getAttribute("aria-label")).toBe("收起 华东集团");
    expect(toggleOf("lazy").getAttribute("aria-label")).toBe("展开 远航贸易集团");
    expect(toggleOf("g").getAttribute("aria-expanded")).toBe("true");
  });

  it("names the row in the column layout", async () => {
    await renderDataTable({ expandToggleLabel: toggleLabel, expandPlacement: "column" });
    const toggle = toggleOf("lazy");
    expect(toggle.closest("td")?.getAttribute("data-part")).toBe("expand-column");
    expect(toggle.getAttribute("aria-label")).toBe("展开 远航贸易集团");
    expect(toggleOf("g").getAttribute("aria-label")).toBe("收起 华东集团");
  });

  it("leaves a host expandIcon alone", async () => {
    await renderDataTable({
      expandToggleLabel: toggleLabel,
      expandable: { expandedRowKeys: [], expandIcon: () => <button type="button" aria-label="自定义" data-part="host-toggle" /> },
    });
    const custom = view!.host.querySelector("tr[data-row-key='g'] [data-part='host-toggle']");
    expect(custom?.getAttribute("aria-label")).toBe("自定义");
  });

  it("names the phone card toggle and forwards cardClassName", async () => {
    await renderDataTable(
      {
        expandToggleLabel: toggleLabel,
        cardClassName: (_record, { depth }) => (depth > 0 ? "app-child" : "app-top"),
      },
      true,
    );
    expect(cardToggleOf("g").getAttribute("aria-label")).toBe("收起 华东集团");
    expect(cardToggleOf("lazy").getAttribute("aria-label")).toBe("展开 远航贸易集团");
    expect(card("g").classList.contains("app-top")).toBe(true);
    expect(card("g1").classList.contains("app-child")).toBe(true);
  });

  it("keeps fixed card labels and the card class unchanged by default", async () => {
    await renderDataTable({}, true);
    expect(cardToggleOf("g").getAttribute("aria-label")).toBe("收起");
    expect(card("c").className).toBe("paper-card p-3");
  });
});

describe("expandToggleLabel — ClientTable", () => {
  it("names the row in both layouts", async () => {
    await renderClientTable({ expandToggleLabel: toggleLabel });
    expect(toggleOf("lazy").getAttribute("aria-label")).toBe("展开 远航贸易集团");
    await view?.unmount();
    await renderClientTable({ expandToggleLabel: toggleLabel, expandPlacement: "column" });
    expect(toggleOf("g").getAttribute("aria-label")).toBe("收起 华东集团");
  });

  it("names the phone card toggle and forwards cardClassName", async () => {
    await renderClientTable(
      { expandToggleLabel: toggleLabel, cardClassName: (record, { index }) => `card-${record.id}-${index}` },
      true,
    );
    expect(cardToggleOf("lazy").getAttribute("aria-label")).toBe("展开 远航贸易集团");
    expect(card("c").classList.contains("card-c-2")).toBe(true);
    expect(card("g1").classList.contains("card-g1-0")).toBe(true);
  });
});

describe("TableExpandIcon expandToggleLabel", () => {
  const noop = () => undefined;
  const record: Row = { id: "g", name: "华东集团" };

  it("prefers expandToggleLabel over labels.toggleLabel", async () => {
    installViewport(false);
    const other = () => "旧名";
    view = await mount(
      <div>
        <TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable record={record} onExpand={noop} expandToggleLabel={toggleLabel} />
        <TableExpandIcon<Row> prefixCls="ant-table" expanded expandable record={record} onExpand={noop} labels={{ ...LABELS, toggleLabel }} />
        <TableExpandIcon<Row> prefixCls="ant-table" expanded expandable record={record} onExpand={noop} labels={{ ...LABELS, toggleLabel: other }} expandToggleLabel={toggleLabel} />
      </div>,
    );
    const toggles = Array.from(view.host.querySelectorAll("[data-part='expand-toggle']"));
    expect(toggles.map((node) => node.getAttribute("aria-label"))).toEqual(["展开 华东集团", "收起 华东集团", "收起 华东集团"]);
  });

  it("wins over labels in both variants", async () => {
    installViewport(false);
    view = await mount(
      <div>
        <TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable record={record} onExpand={noop} labels={LABELS} expandToggleLabel={toggleLabel} />
        <TableExpandIcon<Row> prefixCls="ant-table" expanded expandable record={record} onExpand={noop} variant="column" expandToggleLabel={toggleLabel} />
      </div>,
    );
    const toggles = Array.from(view.host.querySelectorAll("[data-part='expand-toggle']"));
    expect(toggles.map((node) => node.getAttribute("aria-label"))).toEqual(["展开 华东集团", "收起 华东集团"]);
  });

  it("does not touch the leaf placeholder", async () => {
    installViewport(false);
    view = await mount(
      <TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable={false} record={record} onExpand={noop} expandToggleLabel={toggleLabel} />,
    );
    const placeholder = view.host.querySelector("[data-part='expand-placeholder']");
    expect(placeholder?.getAttribute("aria-hidden")).toBe("true");
    expect(placeholder?.hasAttribute("aria-label")).toBe(false);
  });

  it("testId 落到按钮 / 叶子占位 / 内容容器的 data-test-id", async () => {
    installViewport(false);
    view = await mount(
      <div>
        <TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable record={record} onExpand={noop} testId="row-1-toggle" />
        <TableExpandIcon<Row> prefixCls="ant-table" expanded={false} expandable={false} record={record} onExpand={noop} testId="row-2-toggle" />
        <ExpandCellContent testId="row-1-name">甲</ExpandCellContent>
        <ExpandColumnContent level={1} testId="row-2-name">乙</ExpandColumnContent>
      </div>,
    );
    expect(view.host.querySelector("[data-test-id='row-1-toggle']")?.getAttribute("data-part")).toBe("expand-toggle");
    expect(view.host.querySelector("[data-test-id='row-2-toggle']")?.getAttribute("data-part")).toBe("expand-placeholder");
    expect(view.host.querySelector("[data-test-id='row-1-name']")?.getAttribute("data-part")).toBe("expand-cell-content");
    expect(view.host.querySelector("[data-test-id='row-2-name']")?.getAttribute("data-part")).toBe("expand-column-content");
  });
});

describe("./table entry", () => {
  it("exports the expand building blocks named in the 0.6.0 notes", () => {
    expect(tableEntry.withExpandColumn).toBeTypeOf("function");
    expect(tableEntry.rowLevels).toBeTypeOf("function");
    expect(tableEntry.ExpandColumnContent).toBeTypeOf("function");
    expect(tableEntry.TableExpandIcon).toBeTypeOf("function");
    expect(tableEntry.ExpandCellContent).toBeTypeOf("function");
    expect(tableEntry.withExpandCellContent).toBeTypeOf("function");
    expect(tableEntry.withDefaultExpandIcon).toBeTypeOf("function");
    expect(tableEntry.markEasyExpandIcon).toBeTypeOf("function");
    expect(tableEntry.hasNestedRows).toBeTypeOf("function");
    expect(tableEntry.EXPAND_COLUMN_KEY).toBe("__eui_expand__");
    expect(tableEntry.EXPAND_COLUMN_WIDTH).toBe(32);
    expect(tableEntry.DEFAULT_CHILD_INDENT).toBe(16);
  });

  it("keeps internal plumbing out of the entry", () => {
    const entry = tableEntry as Record<string, unknown>;
    expect(entry.withoutIdleExpandIcon).toBeUndefined();
    expect(entry.rowLevelLookup).toBeUndefined();
  });

  it("lets a raw antd Table use the column layout through the entry alone", async () => {
    installViewport(false);
    const expandable = tableEntry.withDefaultExpandIcon<Row>({ expandedRowKeys: ["g"] }, { ...LABELS, toggleLabel });
    const levels = tableEntry.rowLevels(ROWS, undefined);
    const tree = tableEntry.withExpandColumn<Row>(COLUMNS, { expandable, levels, nested: true });
    view = await mount(<Table<Row> rowKey="id" columns={tree.columns} dataSource={ROWS} expandable={tree.expandable} pagination={false} />);
    expect(view.host.querySelector("thead th")?.getAttribute("data-part")).toBe("expand-column");
    expect(toggleOf("g").getAttribute("aria-label")).toBe("收起 华东集团");
    const child = view.host.querySelector("tr[data-row-key='g1'] [data-part='expand-column-content']");
    expect(child?.getAttribute("data-level")).toBe("1");
  });
});
