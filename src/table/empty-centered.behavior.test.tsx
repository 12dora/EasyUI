// @vitest-environment happy-dom
/**
 * User risk: 列表页的空态(表格缺省空、宿主传入的带插画空态)画在 `ListPageTemplate` 的 Card 里,
 * 曾被「卡里一律左对齐」误伤,成了通栏左对齐的一行小字。空列表必须居中,不随所在容器切换。
 */
import type { ColumnsType } from "antd/es/table";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { Card } from "../primitives/card";
import { EmptyState } from "../primitives/empty-state";
import { EmptyIllustration } from "../primitives/illustrations";
import { ListPageTemplate } from "../templates/list-page-template";
import { DataTable, type DataTableLabels } from "./data-table";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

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

const COLUMNS: ColumnsType<Row> = [{ title: "Name", dataIndex: "name", key: "name" }];
const EMPTY_PAGE: Page<Row> = { items: [], page: 1, pageSize: 20, total: 0 };

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: ["q"], defaults: { sort: { key: "name", order: "asc" } } });
  const noop = () => undefined;
  return { query: state, filtered: false, listParams: tableListParams(state), apply: noop, setSearch: noop, setFilter: noop, setSort: noop, setPage: noop, setPageSize: noop, reset: noop, toListParams: () => tableListParams(state) };
}

function emptyTable(empty?: ReactNode) {
  return <DataTable<Row> testId="t" rowKey="id" columns={COLUMNS} page={EMPTY_PAGE} query={stubQuery()} labels={LABELS} empty={empty} />;
}

describe("空表居中", () => {
  it("ListPageTemplate(flush 卡片)里 DataTable 缺省空态居中", async () => {
    view = await mount(<ListPageTemplate header="对账函" surface={{ flush: true }}>{emptyTable()}</ListPageTemplate>);
    const empty = byTestId(view.host, "t-empty");
    expect(empty.getAttribute("data-align")).toBe("center");
    expect(empty.className.split(/\s+/)).toContain("text-center");
  });

  it("ListPageTemplate 里宿主传入的 section + 插画空态居中", async () => {
    const node = <EmptyState size="section" title="没有未完成的对账函" illustration={<EmptyIllustration kind="inbox" />} actions={<button type="button">查看全部</button>} testId="host-empty" />;
    view = await mount(<ListPageTemplate header="对账函" surface={{ flush: true }}>{emptyTable(node)}</ListPageTemplate>);
    const empty = byTestId(view.host, "host-empty");
    expect(empty.getAttribute("data-align")).toBe("center");
    expect(empty.querySelector(".easy-pop-in")?.className.split(/\s+/)).toContain("justify-center");
    expect(empty.querySelector("button")?.parentElement?.className.split(/\s+/)).toContain("justify-center");
  });

  it("普通 Card 里的 DataTable 缺省空态居中", async () => {
    view = await mount(<Card>{emptyTable()}</Card>);
    expect(byTestId(view.host, "t-empty").getAttribute("data-align")).toBe("center");
  });
});
