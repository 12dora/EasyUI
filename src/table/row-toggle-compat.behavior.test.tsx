// @vitest-environment happy-dom
/**
 * 用户风险:点行双触发切换、手机卡片受控展开不触发 `onExpandedRowsChange`、卡片忽略 `showExpandColumn: false`/自定义 `expandIcon`,
 * 以及 `rowExpandable` 切换后卡片缓存了旧的可点态。
 */
import type { ColumnsType } from "antd/es/table";
import { useState, type Key } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DensityTable } from "./density-table";
import { TableCards } from "./table-cards";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const TREE_ROWS: Row[] = [
  { id: "a", name: "华东集团", children: [{ id: "a1", name: "华东一厂" }] },
  { id: "b", name: "南方集团", children: [{ id: "b1", name: "南方一厂" }] },
  { id: "c", name: "独立客户" },
];

const COLUMNS: ColumnsType<Row> = [{ title: "客户", dataIndex: "name", key: "name" }];

let view: MountedView | null = null;
afterEach(async () => {
  await view?.unmount();
  view = null;
});

const rowOf = (key: string) => view!.host.querySelector<HTMLElement>(`tr[data-row-key='${key}']`);
const cardOf = (key: string) => view!.host.querySelector<HTMLElement>(`[data-test-id='t-cards-card'][data-row-key='${key}']`);

const FLAT_ROWS: Row[] = [
  { id: "a", name: "华东集团" },
  { id: "b", name: "南方集团" },
];

describe("点行只切换一次与显式覆盖", () => {
  it("明细行与已展开树形行只切换一次(不双触发);toggleOnRowClick 显式覆盖优先生效", async () => {
    const onExpand = vi.fn();
    view = await mount(
      <DensityTable<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        dataSource={FLAT_ROWS}
        pagination={false}
        expandable={{
          expandedRowRender: (row) => <span>{row.name} 明细</span>,
          onExpand,
        }}
      />,
    );
    await click(rowOf("a")!.querySelector("td:last-child")!);
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(onExpand).toHaveBeenLastCalledWith(true, FLAT_ROWS[0]);

    // 已展开树形行:点一次收起,不会立刻重新展开。
    await view.unmount();
    onExpand.mockReset();
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        mobile="table"
        columns={COLUMNS}
        rows={TREE_ROWS}
        pagination={false}
        expandable={{ defaultExpandedRowKeys: ["a"], onExpand }}
      />,
    );
    expect(rowOf("a1")).not.toBeNull();
    await click(rowOf("a")!.querySelector("td")!);
    expect(rowOf("a1")).toBeNull();
    expect(onExpand).toHaveBeenCalledTimes(1);

    // 显式 toggleOnRowClick: false:点行不展开。
    await view.unmount();
    onExpand.mockReset();
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        mobile="table"
        columns={COLUMNS}
        rows={TREE_ROWS}
        pagination={false}
        expandable={{ toggleOnRowClick: false, onExpand }}
      />,
    );
    expect(rowOf("a")!.className).not.toContain("cursor-pointer");
    await click(rowOf("a")!.querySelector("td")!);
    expect(onExpand).not.toHaveBeenCalled();
    expect(rowOf("a1")).toBeNull();

    // 显式 toggleOnRowClick 谓词: 只对命中行生效。
    await view.unmount();
    onExpand.mockReset();
    view = await mount(
      <ClientTable<Row>
        testId="t"
        rowKey="id"
        mobile="table"
        columns={COLUMNS}
        rows={TREE_ROWS}
        pagination={false}
        expandable={{ toggleOnRowClick: (row) => row.id === "b", onExpand }}
      />,
    );
    await click(rowOf("a")!.querySelector("td")!);
    await click(rowOf("b")!.querySelector("td")!);
    expect(rowOf("a1")).toBeNull();
    expect(rowOf("b1")).not.toBeNull();
    expect(onExpand).toHaveBeenCalledTimes(1);
  });
});

describe("TableCards:受控展开、按钮资格与缓存失效", () => {
  it("受控 expandedRowKeys + onExpandedRowsChange 正常展开与收起,并同时调用 onExpand 与 onExpandedRowsChange", async () => {
    const onExpand = vi.fn();
    const onExpandedRowsChange = vi.fn();
    function ControlledCards() {
      const [keys, setKeys] = useState<readonly Key[]>([]);
      return (
        <TableCards<Row>
          testId="t"
          rowKey="id"
          columns={COLUMNS}
          rows={TREE_ROWS}
          expandable={{
            expandedRowKeys: keys,
            onExpand,
            onExpandedRowsChange: (next) => {
              onExpandedRowsChange(next);
              setKeys(next);
            },
          }}
        />
      );
    }
    view = await mount(<ControlledCards />);
    expect(cardOf("a1")).toBeNull();
    await click(cardOf("a")!);
    expect(onExpand).toHaveBeenLastCalledWith(true, TREE_ROWS[0]);
    expect(onExpandedRowsChange).toHaveBeenLastCalledWith(["a"]);
    expect(cardOf("a1")).not.toBeNull();
    await click(cardOf("a")!);
    expect(onExpand).toHaveBeenLastCalledWith(false, TREE_ROWS[0]);
    expect(onExpandedRowsChange).toHaveBeenLastCalledWith([]);
    expect(view.host.querySelector("[data-part='card-children']")).toBeNull();

    // 宿主不更新受控 keys 时,本地状态不得偷偷展开。
    await view.unmount();
    const blocked = vi.fn();
    view = await mount(
      <TableCards<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        rows={TREE_ROWS}
        expandable={{ expandedRowKeys: [], onExpandedRowsChange: blocked }}
      />,
    );
    await click(cardOf("a")!);
    expect(blocked).toHaveBeenCalledWith(["a"]);
    expect(cardOf("a1")).toBeNull();
  });

  it("showExpandColumn: false 隐藏箭头并关闭整卡点击;宿主自定义 expandIcon 同样关闭整卡点击", async () => {
    view = await mount(
      <TableCards<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        rows={TREE_ROWS}
        expandable={{ showExpandColumn: false }}
      />,
    );
    expect(cardOf("a")!.querySelector("[data-part='expand-toggle']")).toBeNull();
    expect(cardOf("a")!.className).not.toContain("cursor-pointer");
    await click(cardOf("a")!);
    expect(cardOf("a1")).toBeNull();

    await view.unmount();
    view = await mount(
      <TableCards<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        rows={TREE_ROWS}
        expandable={{ expandIcon: () => <span /> }}
      />,
    );
    expect(cardOf("a")!.className).not.toContain("cursor-pointer");
    await click(cardOf("a")!);
    expect(cardOf("a1")).toBeNull();
  });

  it("稳定 rows 下更换 rowExpandable 立即刷新卡片可点态与手形指针缓存", async () => {
    const onlyA = (row: Row) => row.id === "a";
    const onlyB = (row: Row) => row.id === "b";
    view = await mount(
      <TableCards<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        rows={TREE_ROWS}
        expandable={{ rowExpandable: onlyA }}
      />,
    );
    expect(cardOf("a")!.className).toContain("cursor-pointer");
    expect(cardOf("b")!.className).not.toContain("cursor-pointer");

    await view.rerender(
      <TableCards<Row>
        testId="t"
        rowKey="id"
        columns={COLUMNS}
        rows={TREE_ROWS}
        expandable={{ rowExpandable: onlyB }}
      />,
    );
    expect(cardOf("a")!.className).not.toContain("cursor-pointer");
    expect(cardOf("b")!.className).toContain("cursor-pointer");
    await click(cardOf("a")!);
    expect(cardOf("a1")).toBeNull();
    await click(cardOf("b")!);
    expect(cardOf("b1")).not.toBeNull();
  });
});
