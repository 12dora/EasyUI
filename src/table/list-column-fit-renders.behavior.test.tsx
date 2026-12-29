// @vitest-environment happy-dom
/**
 * 用户风险:按内容定宽的接线挂在每张 ClientTable / DataTable 上;没写 `fit` / `grow` 的表格(绝大多数)换数据、翻页时
 * 不能因此多渲染一遍(渲染期 setState 会让整张表在同一次更新里重跑一遍)。
 * 用 `tableLoad`(两张表每次渲染各调一次)数表格组件的渲染次数。
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { SkeletonDelayProvider } from "../primitives/skeleton-delay";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";
import type { MobileColumn } from "./table-columns";

const renders = vi.hoisted(() => ({ count: 0 }));

vi.mock("./data-table-refresh", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./data-table-refresh")>();
  return {
    ...actual,
    tableLoad: ((...args: Parameters<typeof actual.tableLoad>) => {
      renders.count += 1;
      return actual.tableLoad(...args);
    }) as typeof actual.tableLoad,
  };
});

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = { search: "Search", reset: "Reset", filter: "Filter", sortAsc: "Asc", sortDesc: "Desc", empty: "Empty", pageSize: "/ page" };

interface Row {
  id: string;
  name: string;
}

const COLUMNS: MobileColumn<Row>[] = [{ title: "客户", dataIndex: "name", key: "name", width: 160 }];

const rowsOf = (prefix: string, count: number): Row[] => Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}`, name: `${prefix} ${index}` }));

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

/** 一次更新里表格组件渲染了几遍。 */
async function rendersOf(update: () => Promise<void>): Promise<number> {
  const before = renders.count;
  await update();
  return renders.count - before;
}

describe("没写 fit / grow 的 ClientTable:换数据、翻页不多渲染", () => {
  const client = (rows: Row[]) => <ClientTable<Row> testId="plain-client" rowKey="id" columns={COLUMNS} rows={rows} labels={LABELS} pagination={{ pageSize: 2, showSizeChanger: false }} mobile="table" />;

  it("换一组行:只渲染一遍", async () => {
    view = await mount(client(rowsOf("a", 4)));
    expect(await rendersOf(() => view!.rerender(client(rowsOf("a", 4))))).toBe(1);
  });

  it("翻页:只渲染一遍", async () => {
    const rows = rowsOf("a", 4);
    view = await mount(client(rows));
    const next = view.host.querySelector(".ant-pagination-item-2") as HTMLElement;
    const count = await rendersOf(async () => {
      await act(async () => {
        next.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      });
    });
    expect(count).toBe(1);
  });
});

describe("没写 fit / grow 的 DataTable:换页数据不多渲染", () => {
  function stubQuery(): TableQuery {
    const state = parseTableQuery("", { keys: [] });
    const noop = () => undefined;
    return { query: state, filtered: false, listParams: tableListParams(state), apply: noop, setSearch: noop, setFilter: noop, setSort: noop, setPage: noop, setPageSize: noop, reset: noop, toListParams: () => tableListParams(state) };
  }
  const query = stubQuery();
  const pageOf = (items: Row[]): Page<Row> => ({ items, page: 1, pageSize: 20, total: items.length });
  const table = (page: Page<Row>) => (
    <SkeletonDelayProvider delayMs={0}>
      <DataTable<Row> testId="plain-data" rowKey="id" columns={COLUMNS} page={page} query={query} labels={LABELS} mobile="table" />
    </SkeletonDelayProvider>
  );

  it("新一页数据:只渲染一遍", async () => {
    view = await mount(table(pageOf(rowsOf("a", 3))));
    expect(await rendersOf(() => view!.rerender(table(pageOf(rowsOf("b", 3)))))).toBe(1);
  });
});
