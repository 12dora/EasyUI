// @vitest-environment happy-dom
/**
 * User risk: hosts hand the whole `useAsyncData` result to the table (`state={asyncData}`)
 * instead of folding `loading || refreshing` into one boolean. The table must read the
 * three flags itself: first load = antd spinner (cards: skeleton), refresh = rows stay,
 * dimmed, with the top bar — including an **empty** page being refetched, which a
 * row-count guess would wrongly paint as a first load.
 */
import type { ColumnsType } from "antd/es/table";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import type { TableAsyncState } from "./data-table-refresh";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";
import { SkeletonDelayProvider } from "../primitives/skeleton-delay";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "Search",
  reset: "Reset",
  filter: "Filter",
  sortAsc: "Ascending",
  sortDesc: "Descending",
  empty: "Nothing here yet",
  pageSize: "/ page",
};

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "a", name: "Registry" },
  { id: "b", name: "Portal" },
];
const COLUMNS: ColumnsType<Row> = [{ title: "Name", dataIndex: "name", key: "name" }];
const PAGE: Page<Row> = { items: ROWS, page: 1, pageSize: 20, total: 2 };
const EMPTY_PAGE: Page<Row> = { items: [], page: 1, pageSize: 20, total: 0 };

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

const QUERY = stubQuery();

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode, compact = false) {
  const framed = (
    <SkeletonDelayProvider delayMs={0}>
      <CompactLayoutProvider compact={compact}>{node}</CompactLayoutProvider>
    </SkeletonDelayProvider>
  );
  if (view) await view.rerender(framed);
  else view = await mount(framed);
  return view.host;
}

function idle<D>(data: D | null): TableAsyncState<D> {
  return { data, loading: false, refreshing: false };
}

function dataTable(state: TableAsyncState<Page<Row>>) {
  return <DataTable<Row> testId="list" rowKey="id" columns={COLUMNS} query={QUERY} labels={LABELS} state={state} />;
}

function clientTable(state: TableAsyncState<readonly Row[]>) {
  return <ClientTable<Row> testId="list" rowKey="id" columns={COLUMNS} labels={LABELS} state={state} />;
}

function rowCount(host: ParentNode): number {
  return host.querySelectorAll("tbody tr[data-row-key]").length;
}

function spinning(host: ParentNode): boolean {
  return host.querySelector(".ant-spin-spinning") !== null;
}

function bar(host: ParentNode, id = "list-refreshing"): HTMLElement | null {
  return host.querySelector<HTMLElement>(`[data-test-id="${id}"]`);
}

/** Only the flags; `data` comes from the row list each case passes. */
type Flags = Partial<Pick<TableAsyncState<unknown>, "loading" | "refreshing">>;

/** Same case, both tables: rows (or `null` = nothing loaded yet) + flags → the table under test. */
function serverCase(data: Row[] | null, flags: Flags = {}) {
  return dataTable({ ...idle(data === null ? null : { ...PAGE, items: data, total: data.length }), ...flags });
}

function clientCase(data: Row[] | null, flags: Flags = {}) {
  return clientTable({ ...idle<readonly Row[]>(data), ...flags });
}

describe.each([
  { name: "DataTable", table: serverCase },
  { name: "ClientTable", table: clientCase },
])("$name state={asyncData}", ({ table }) => {
  it("paints state.data when idle", async () => {
    const host = await render(table(ROWS));
    expect(rowCount(host)).toBe(2);
    expect(spinning(host)).toBe(false);
    expect(bar(host)).toBeNull();
  });

  it("state.loading with no data keeps the antd spinner and no bar", async () => {
    const host = await render(table(null, { loading: true }));
    expect(spinning(host)).toBe(true);
    expect(bar(host)).toBeNull();
  });

  it("first load never shows the empty-state copy under the spinner", async () => {
    const host = await render(table(null, { loading: true }));
    expect(host.querySelector('[data-test-id="list-empty"]')).toBeNull();
    expect(host.querySelector(".ant-table-placeholder .invisible[aria-hidden='true']")).not.toBeNull();
    await render(table([]));
    expect(host.querySelector('[data-test-id="list-empty"]')?.textContent).toContain("Nothing here yet");
  });

  it("state.refreshing with rows dims them under the top bar, no spinner", async () => {
    const host = await render(table(ROWS, { refreshing: true }));
    expect(rowCount(host)).toBe(2);
    expect(spinning(host)).toBe(false);
    expect(bar(host)?.className).toContain("easy-nav-progress-grow");
    expect(host.querySelector("[data-refreshing]")?.getAttribute("aria-busy")).toBe("true");
  });

  it("an empty page being refetched shows the bar, not a first-load spinner", async () => {
    const host = await render(table([], { refreshing: true }));
    expect(spinning(host)).toBe(false);
    expect(bar(host)).not.toBeNull();
    expect(byTestId(host, "list-empty").textContent).toContain("Nothing here yet");
  });
});

describe("state={asyncData} in the cards form", () => {
  it("DataTable cards: first load is the skeleton, refresh with rows is the bar", async () => {
    let host = await render(dataTable({ data: null, loading: true, refreshing: false }), true);
    expect(byTestId(host, "list-cards-loading")).toBeTruthy();
    expect(bar(host, "list-cards-refreshing")).toBeNull();
    host = await render(dataTable({ data: PAGE, loading: false, refreshing: true }), true);
    expect(host.querySelector("[data-test-id='list-cards-loading']")).toBeNull();
    expect(bar(host, "list-cards-refreshing")).not.toBeNull();
  });

  it("ClientTable cards: an empty list being refetched shows the bar and the empty state, no skeleton", async () => {
    const host = await render(clientTable({ data: [], loading: false, refreshing: true }), true);
    expect(host.querySelector("[data-test-id='list-cards-loading']")).toBeNull();
    expect(bar(host, "list-cards-refreshing")).not.toBeNull();
    expect(byTestId(host, "list-empty")).toBeTruthy();
  });

  it("ClientTable cards: state.loading with no data is the skeleton", async () => {
    const host = await render(clientTable({ data: null, loading: true, refreshing: false }), true);
    expect(byTestId(host, "list-cards-loading")).toBeTruthy();
    expect(bar(host, "list-cards-refreshing")).toBeNull();
  });
});

describe("explicit data props stay the source of truth", () => {
  it("DataTable: boolean loading on an empty page is still a first load (row-count rule)", async () => {
    const host = await render(
      <DataTable<Row> testId="list" rowKey="id" columns={COLUMNS} query={QUERY} labels={LABELS} page={EMPTY_PAGE} loading />,
    );
    expect(spinning(host)).toBe(true);
    expect(bar(host)).toBeNull();
  });
});
