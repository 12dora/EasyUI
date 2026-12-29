// @vitest-environment happy-dom
/**
 * 用户风险:再导出的汇总行组件没有接到 antd 表格的 `summary` 位,合计行不渲染或错位。渲染真实 antd Table(不 mock)。
 */
import { Table } from "antd";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { TableSummary, TableSummaryCell, TableSummaryRow } from "./index";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let view: MountedView | null = null;

beforeEach(() => installReducedMotion());

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

describe("TableSummary", () => {
  it("是 antd 的 Table.Summary 家族,summary 渲染函数里能画出合计行", async () => {
    expect(TableSummary).toBe(Table.Summary);
    expect(TableSummaryRow).toBe(Table.Summary.Row);
    expect(TableSummaryCell).toBe(Table.Summary.Cell);
    view = await mount(
      <Table
        pagination={false}
        rowKey="id"
        columns={[
          { title: "名称", dataIndex: "name" },
          { title: "金额", dataIndex: "amount" },
        ]}
        dataSource={[{ id: "1", name: "甲", amount: 10 }]}
        summary={() => (
          <TableSummary>
            <TableSummaryRow>
              <TableSummaryCell index={0}>合计</TableSummaryCell>
              <TableSummaryCell index={1}>10</TableSummaryCell>
            </TableSummaryRow>
          </TableSummary>
        )}
      />,
    );
    const cells = Array.from(view.host.querySelectorAll("tfoot td")).map((cell) => cell.textContent);
    expect(cells).toEqual(["合计", "10"]);
  });
});
