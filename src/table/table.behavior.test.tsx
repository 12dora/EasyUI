// @vitest-environment node
/**
 * User risk: the table shell is the single antd Table boundary for hosts —
 * if the pagination envelope, empty state or test hooks regress, every list
 * page in every consuming host regresses at once.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SkeletonDelayProvider } from "../primitives/skeleton-delay";
import { DataTableShell } from "./data-table-shell";

interface Row {
  id: string;
  name: string;
}

const columns = [{ title: "Name", dataIndex: "name", key: "name" }];
const rows: Row[] = [
  { id: "r1", name: "Alpha" },
  { id: "r2", name: "Beta" },
];

describe("DataTableShell antd boundary contract", () => {
  it("renders columns, rows and the data-test-id hook", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row>
        columns={columns}
        dataSource={rows}
        rowKey={(r) => r.id}
        testId="example-table"
      />,
    );
    expect(markup).toContain('data-test-id="example-table"');
    expect(markup).toContain("Name");
    expect(markup).toContain("Alpha");
    expect(markup).toContain("Beta");
  });

  it("maps the pagination envelope onto antd pagination (page starts at 1)", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row>
        columns={columns}
        dataSource={rows}
        rowKey={(r) => r.id}
        pagination={{ page: 2, pageSize: 10, totalItems: 57, totalPages: 6 }}
      />,
    );
    // 57 items / 10 per page → 6 pages, current page 2 marked active.
    expect(markup).toContain('title="6"');
    expect(markup).toMatch(/ant-pagination-item-active[^>]*title="2"|title="2"[^>]*ant-pagination-item-active/);
  });

  it("refreshing with rows keeps them visible and dimmed under a top bar, no antd spinner", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row> columns={columns} dataSource={rows} rowKey={(r) => r.id} loading testId="t" />,
    );
    expect(markup).toContain("Alpha");
    expect(markup).not.toContain("ant-spin-spinning");
    expect(markup).toContain('data-test-id="t-refreshing"');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain("opacity-60");
  });

  it("first load (no rows) keeps the antd loading mask and no refresh bar", () => {
    const markup = renderToStaticMarkup(
      <SkeletonDelayProvider delayMs={0}>
        <DataTableShell<Row> columns={columns} dataSource={[]} rowKey={(r) => r.id} loading testId="t" />
      </SkeletonDelayProvider>,
    );
    expect(markup).toContain("ant-spin-spinning");
    expect(markup).not.toContain("t-refreshing");
    expect(markup).not.toContain("opacity-60");
  });

  it("omits pagination entirely when no envelope is given", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row> columns={columns} dataSource={rows} rowKey={(r) => r.id} />,
    );
    expect(markup).not.toContain("ant-pagination");
  });

  it("shows the host-provided empty text for an empty dataSource", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row>
        columns={columns}
        dataSource={[]}
        rowKey={(r) => r.id}
        empty="Nothing here yet"
      />,
    );
    expect(markup).toContain("Nothing here yet");
  });
});

describe("DataTableShell 与 DataTable 同名属性(0.8.0)", () => {
  it("testId 落到根节点 data-test-id", () => {
    const markup = renderToStaticMarkup(<DataTableShell<Row> columns={columns} dataSource={rows} rowKey={(r) => r.id} testId="shell" />);
    expect(markup).toContain('data-test-id="shell"');
  });

  it("summary 合计行与 antdProps 逃生口原样到达 antd Table", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row>
        columns={columns}
        dataSource={rows}
        rowKey={(r) => r.id}
        antdProps={{ bordered: true }}
        summary={() => <tr data-test-id="summary-row"><td>合计</td></tr>}
      />,
    );
    expect(markup).toContain("ant-table-bordered");
    expect(markup).toContain('data-test-id="summary-row"');
  });

  it("rowHref 让行可聚焦(服务端渲染也带上 tabindex)", () => {
    const markup = renderToStaticMarkup(
      <DataTableShell<Row> columns={columns} dataSource={rows} rowKey={(r) => r.id} rowHref={(r) => `/rows/${r.id}`} />,
    );
    expect(markup).toContain('tabindex="0"');
    expect(markup).toContain('data-activatable="true"');
  });
});
