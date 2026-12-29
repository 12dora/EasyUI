// @vitest-environment happy-dom
/**
 * 用户风险:受控检索列的关键词只归宿主。改别的筛选时 antd / 卡片工具条会把所有受控列的当前值一并报上来,
 * 若不剔除,宿主的关键词就会写进 `DataTable` 的 `TableQuery` / URL(`param` 为 `q` 时还变成 `TableQuery.q`)。
 * 这里钉住真实挂载下的几条路:
 *   - `DataTable`(桌面表头与手机卡片)改别的筛选,`query.apply` 的补丁里没有受控列的 key;
 *   - `ClientTable` 改别的筛选,`onFilters` 里没有受控列的 key;
 *   - 真实 antd `Table` 里打开漏斗 → 提交 → 宿主更新 `value` → 再打开,草稿是新值;提交不触发表格 `onChange`;
 *   - 没改的提交不再调用 `onSearch`;输入法组字中的回车不提交(表头漏斗与卡片检索框);
 *   - 展开列版式 + `expandToggleTestId`:父行带 testId,叶子行什么都不画。
 */
import type { ColumnsType } from "antd/es/table";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, click, fill, mount, settle, type MountedView } from "../enterprise/behavior-test-utils";
import { PHONE_MEDIA_QUERY } from "../primitives/use-media-query";
import { ClientTable } from "./client-table";
import { DataTable } from "./data-table";
import { DensityTable } from "./density-table";
import { controlledSearchColumn, filterColumn, type TableHeaderLabels } from "./table-columns";
import { parseTableQuery, tableListParams, type TableQuery, type TableQueryState } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: TableHeaderLabels = { search: "Search", reset: "Reset", filter: "Filter" };

interface Row {
  id: string;
  name: string;
  status: string;
  children?: Row[];
}

const ROWS: Row[] = [
  { id: "a", name: "fire", status: "on" },
  { id: "b", name: "water", status: "off" },
];

const REAL_MATCH_MEDIA = Object.getOwnPropertyDescriptor(window, "matchMedia");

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

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
  if (REAL_MATCH_MEDIA) Object.defineProperty(window, "matchMedia", REAL_MATCH_MEDIA);
  else Reflect.deleteProperty(window, "matchMedia");
});

function stubQuery(apply: TableQuery["apply"]): TableQuery {
  const state = parseTableQuery("", { keys: ["q", "status"] });
  const noop = () => undefined;
  return {
    query: state,
    filtered: false,
    listParams: tableListParams(state),
    apply,
    setSearch: noop,
    setFilter: noop,
    setSort: noop,
    setPage: noop,
    setPageSize: noop,
    reset: noop,
    toListParams: () => tableListParams(state),
  };
}

function columnsOf(query: TableQueryState, onSearch: (value: string) => void): ColumnsType<Row> {
  return [
    controlledSearchColumn<Row>({ title: "Name", dataIndex: "name" }, { param: "q", value: "fire", onSearch, labels: LABELS, testId: "name-search" }),
    filterColumn<Row>(
      { title: "Status", dataIndex: "status" },
      { param: "status", query, options: [{ text: "On", value: "on" }, { text: "Off", value: "off" }], labels: LABELS, testId: "status-filter" },
    ),
  ];
}

/** antd 下拉渲染在 body 的弹层里。 */
function inBody(testId: string): HTMLElement {
  return byTestId(document.body, testId);
}

/** 表头里某个筛选图标所在的 antd 触发器。 */
async function openFunnel(iconTestId: string): Promise<void> {
  const icon = inBody(iconTestId);
  await click(icon.closest(".ant-table-filter-trigger") ?? icon);
  await settle(20);
}

/** 在 antd 自带的枚举筛选下拉里勾一项并点「确定」。 */
async function pickNativeFilter(text: string): Promise<void> {
  const item = [...document.body.querySelectorAll<HTMLElement>(".ant-dropdown-menu-item")].find((node) => node.textContent?.includes(text));
  if (!item) throw new Error(`no filter item ${text}`);
  await click(item);
  const ok = document.body.querySelector<HTMLElement>(".ant-table-filter-dropdown-btns .ant-btn-primary");
  if (!ok) throw new Error("no filter OK button");
  await click(ok);
  await settle(20);
}

describe("controlled search key stays with the host", () => {
  it("DataTable desktop: another header filter does not write the controlled keyword into the query", async () => {
    installViewport(false);
    const apply = vi.fn();
    const query = stubQuery(apply);
    view = await mount(
      <DataTable<Row> testId="list" rowKey="id" columns={columnsOf(query.query, vi.fn())} page={{ items: ROWS, page: 1, pageSize: 20, total: 2 }} query={query} />,
    );
    await openFunnel("status-filter-icon");
    await pickNativeFilter("On");
    expect(apply).toHaveBeenCalled();
    const patch = apply.mock.calls.at(-1)![0] as { filters: Record<string, string[]> };
    expect(patch.filters.status).toEqual(["on"]);
    expect("q" in patch.filters).toBe(false);
  });

  it("DataTable phone cards: a card filter chip does not carry the controlled keyword", async () => {
    installViewport(true);
    const apply = vi.fn();
    const query = stubQuery(apply);
    view = await mount(
      <DataTable<Row> testId="list" rowKey="id" columns={columnsOf(query.query, vi.fn())} page={{ items: ROWS, page: 1, pageSize: 20, total: 2 }} query={query} />,
    );
    await click(byTestId(view.host, "list-cards-filters-toggle"));
    await click(byTestId(view.host, "list-cards-filter-status-on"));
    expect(apply).toHaveBeenCalled();
    const patch = apply.mock.calls.at(-1)![0] as { filters: Record<string, string[]> };
    expect(patch.filters.status).toEqual(["on"]);
    expect("q" in patch.filters).toBe(false);
  });

  it("DataTable phone cards: the card search box submits to onSearch, not to the query", async () => {
    installViewport(true);
    const apply = vi.fn();
    const onSearch = vi.fn();
    const query = stubQuery(apply);
    view = await mount(
      <DataTable<Row> testId="list" rowKey="id" columns={columnsOf(query.query, onSearch)} page={{ items: ROWS, page: 1, pageSize: 20, total: 2 }} query={query} />,
    );
    const input = byTestId(view.host, "list-cards-search-q") as HTMLInputElement;
    expect(input.value).toBe("fire");
    await fill(input, "water");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(onSearch).toHaveBeenCalledWith("water");
    expect(apply).not.toHaveBeenCalled();
  });

  it("ClientTable desktop: another header filter does not report the controlled key to onFilters", async () => {
    installViewport(false);
    const onFilters = vi.fn();
    const state: TableQueryState = { filters: {}, q: "", sort: null, page: 1, pageSize: 0 };
    view = await mount(<ClientTable<Row> testId="list" rowKey="id" columns={columnsOf(state, vi.fn())} rows={ROWS} onFilters={onFilters} />);
    await openFunnel("status-filter-icon");
    await pickNativeFilter("On");
    expect(onFilters).toHaveBeenCalled();
    const filters = onFilters.mock.calls.at(-1)![0] as Record<string, string[]>;
    expect(filters.status).toEqual(["on"]);
    expect("q" in filters).toBe(false);
  });
});

/** 宿主持有关键词、服务端分页的 DensityTable(真实 antd Table)。 */
function ServerTable({ onSearch, onChange }: { onSearch: (value: string) => void; onChange: () => void }) {
  const [keyword, setKeyword] = useState("");
  const columns = [
    controlledSearchColumn<Row>(
      { title: "Name", dataIndex: "name", key: "name" },
      {
        param: "q",
        value: keyword,
        onSearch: (value) => {
          onSearch(value);
          setKeyword(value);
        },
        labels: LABELS,
        testId: "name-search",
      },
    ),
  ];
  return <DensityTable<Row> testId="server" rowKey="id" columns={columns} dataSource={ROWS} pagination={false} onChange={onChange} />;
}

describe("controlledSearchColumn in a real antd Table", () => {
  it("submits, follows the new host value on reopen, and never fires the table onChange", async () => {
    installViewport(false);
    const onSearch = vi.fn();
    const onChange = vi.fn();
    view = await mount(<ServerTable onSearch={onSearch} onChange={onChange} />);
    await openFunnel("name-search-icon");
    await fill(inBody("name-search-input") as HTMLInputElement, " fire ");
    await click(inBody("name-search-submit"));
    await settle(20);
    expect(onSearch).toHaveBeenCalledWith("fire");
    expect(byTestId(view.host, "name-search-icon").getAttribute("data-active")).toBe("true");
    await openFunnel("name-search-icon");
    expect((inBody("name-search-input") as HTMLInputElement).value).toBe("fire");
    // 没改就「搜索」:不再调用 onSearch(宿主不必回第一页重新取数)。
    await click(inBody("name-search-submit"));
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("does not submit on an IME composition Enter", async () => {
    installViewport(false);
    const onSearch = vi.fn();
    view = await mount(<ServerTable onSearch={onSearch} onChange={vi.fn()} />);
    await openFunnel("name-search-icon");
    const field = inBody("name-search-input") as HTMLInputElement;
    await fill(field, "zhong");
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true }));
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, keyCode: 229 } as KeyboardEventInit));
    expect(onSearch).not.toHaveBeenCalled();
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    expect(onSearch).toHaveBeenCalledWith("zhong");
  });

  it("does not submit the phone card search box on an IME composition Enter", async () => {
    installViewport(true);
    const onSearch = vi.fn();
    const state: TableQueryState = { filters: {}, q: "", sort: null, page: 1, pageSize: 0 };
    view = await mount(<ClientTable<Row> testId="list" rowKey="id" columns={columnsOf(state, onSearch)} rows={ROWS} />);
    const input = byTestId(view.host, "list-cards-search-q") as HTMLInputElement;
    await fill(input, "zhong");
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true, isComposing: true }));
    expect(onSearch).not.toHaveBeenCalled();
  });
});

const TREE: Row[] = [
  { id: "g", name: "group", status: "on", children: [{ id: "g1", name: "child", status: "on" }] },
  { id: "c", name: "single", status: "off" },
];

function ExpandColumnTestIdTable() {
  return (
    <ClientTable<Row>
      testId="tree"
      rowKey="id"
      columns={[{ title: "Name", dataIndex: "name", key: "name" }]}
      rows={TREE}
      expandable={{ rowExpandable: (row) => Boolean(row.children) }}
      expandPlacement="column"
      expandToggleTestId={(row) => `toggle-${row.id}`}
    />
  );
}

describe("expandToggleTestId in the column layout", () => {
  it("tags the parent arrow and draws nothing on leaves", async () => {
    installViewport(false);
    view = await mount(<ExpandColumnTestIdTable />);
    const toggle = byTestId(view.host, "toggle-g");
    expect(toggle.getAttribute("data-part")).toBe("expand-toggle");
    expect(toggle.closest("td")?.getAttribute("data-part")).toBe("expand-column");
    expect(view.host.querySelector("[data-test-id='toggle-c']")).toBeNull();
    const leafCell = view.host.querySelector("tr[data-row-key='c'] td[data-part='expand-column']");
    expect(leafCell?.querySelector("[data-part='expand-toggle'], [data-part='expand-placeholder']")).toBeNull();
  });
});
