// @vitest-environment happy-dom
/**
 * 原生 antd 对等性测试(动效关闭 `MotionPolicy level="none"`):
 * 1. 纯 children 隐式树(无 `expandable`):保留 antd 原生箭头与未包 `ExpandCellContent` 的首列布局;
 * 2. `antdProps` 受控树(无 `expandable`):初始展开态保持、点击回调与键序与原生 antd 一致;
 * 3. `defaultExpandAllRows` + 分页 / 筛选:仅按当前显示页初始化并保持 rc-table 前序 DFS 键序;
 * 4. 索引 `rowKey` + 排序 + `expandedRowRender`:点击排序后的行展开对应明细行、键与回调一致;
 * 5. `bigint` 行键:桌面与原生 antd 同样保留 `bigint` 类型,桌面 ↔ 卡片切换与卡片点击不丢展开与键类型。
 */
import { Table } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useState, type Key } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { MotionPolicy } from "../motion-policy";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { DataTable } from "./data-table";
import { DataTableShell } from "./data-table-shell";
import { DensityTable } from "./density-table";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row { id: string; name: string; group?: string; children?: Row[]; }
interface BigRow { id: bigint; name: string; children?: BigRow[]; }

const COLS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];
const BIG_COLS: ColumnsType<BigRow> = [{ title: "名称", dataIndex: "name", key: "name" }];

const TREE: Row[] = [
  { id: "p1", name: "一组", group: "A", children: [{ id: "p1a", name: "一-甲", group: "A", children: [{ id: "p1a1", name: "一-甲-1", group: "A" }] }, { id: "p1b", name: "一-乙", group: "A" }] },
  { id: "p2", name: "二组", group: "A", children: [{ id: "p2a", name: "二-甲", group: "A" }] },
  { id: "p3", name: "三组", group: "B", children: [{ id: "p3a", name: "三-甲", group: "B" }] },
];

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: [] });
  const noop = () => undefined;
  return { query: state, filtered: false, listParams: tableListParams(state), apply: noop, setSearch: noop, setFilter: noop, setSort: noop, setPage: noop, setPageSize: noop, reset: noop, toListParams: () => tableListParams(state) };
}

const visibleRowKeys = (host: ParentNode) =>
  Array.from(host.querySelectorAll<HTMLElement>("tbody tr.ant-table-row")).map((tr) => tr.getAttribute("data-row-key"));

const nativeToggle = (host: ParentNode, key: string): HTMLElement => {
  const el = host.querySelector<HTMLElement>(`tr[data-row-key='${key}'] button.ant-table-row-expand-icon`);
  if (!el) throw new Error(`missing native toggle ${key}`);
  return el;
};

const anyToggle = (host: ParentNode, key: string): HTMLElement => {
  const el = host.querySelector<HTMLElement>(`tr[data-row-key='${key}'] [data-part='expand-toggle'], tr[data-row-key='${key}'] button.ant-table-row-expand-icon`);
  if (!el) throw new Error(`missing toggle ${key}`);
  return el;
};

let viewA: MountedView | null = null;
let viewB: MountedView | null = null;
let viewC: MountedView | null = null;

afterEach(async () => {
  await viewA?.unmount();
  await viewB?.unmount();
  await viewC?.unmount();
  viewA = null;
  viewB = null;
  viewC = null;
});

describe("0.118 无动效与原生 antd 对等性", () => {
  it("纯 children 隐式树(无 expandable):DataTable / ClientTable 保留 antd 原生箭头且首列不包 ExpandCellContent", async () => {
    viewA = await mount(<Table<Row> rowKey="id" columns={COLS} dataSource={TREE} pagination={false} />);
    viewB = await mount(<MotionPolicy level="none"><ClientTable<Row> testId="ct" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} /></MotionPolicy>);
    viewC = await mount(<MotionPolicy level="none"><DataTable<Row> testId="dt" rowKey="id" mobile="table" columns={COLS} page={{ items: TREE, page: 1, pageSize: 20, total: 3 }} query={stubQuery()} /></MotionPolicy>);

    for (const v of [viewB, viewC]) {
      expect(v.host.querySelector("[data-part='expand-toggle']")).toBeNull();
      expect(v.host.querySelector("[data-part='expand-cell-content']")).toBeNull();
      expect(v.host.querySelectorAll("button.ant-table-row-expand-icon").length).toBe(viewA.host.querySelectorAll("button.ant-table-row-expand-icon").length);
    }

    await click(nativeToggle(viewA.host, "p1"));
    await click(nativeToggle(viewB.host, "p1"));
    await click(nativeToggle(viewC.host, "p1"));
    expect(visibleRowKeys(viewB.host)).toEqual(visibleRowKeys(viewA.host));
    expect(visibleRowKeys(viewC.host)).toEqual(visibleRowKeys(viewA.host));
  });

  it("antdProps 受控树(无 expandable):初始展开行不收起,点击回调与键序同原生 antd", async () => {
    const plainLog: unknown[] = [];
    const clientLog: unknown[] = [];
    const shellLog: unknown[] = [];

    function PlainControlled() {
      const [keys, setKeys] = useState<readonly Key[]>(["p1"]);
      return <Table<Row> rowKey="id" columns={COLS} dataSource={TREE} pagination={false} expandedRowKeys={keys} onExpandedRowsChange={(n) => { plainLog.push([...n]); setKeys(n); }} />;
    }
    function ClientControlled() {
      const [keys, setKeys] = useState<readonly Key[]>(["p1"]);
      return <MotionPolicy level="none"><ClientTable<Row> testId="ac" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={false} antdProps={{ expandedRowKeys: keys, onExpandedRowsChange: (n) => { clientLog.push([...n]); setKeys(n); } }} /></MotionPolicy>;
    }
    function ShellControlled() {
      const [keys, setKeys] = useState<readonly Key[]>(["p1"]);
      return <MotionPolicy level="none"><DataTableShell<Row> testId="as" rowKey="id" columns={COLS} dataSource={TREE} antdProps={{ expandedRowKeys: keys, onExpandedRowsChange: (n) => { shellLog.push([...n]); setKeys(n); } }} /></MotionPolicy>;
    }

    viewA = await mount(<PlainControlled />);
    viewB = await mount(<ClientControlled />);
    viewC = await mount(<ShellControlled />);

    expect(visibleRowKeys(viewB.host)).toEqual(visibleRowKeys(viewA.host));
    expect(visibleRowKeys(viewC.host)).toEqual(visibleRowKeys(viewA.host));
    expect(visibleRowKeys(viewB.host)).toEqual(["p1", "p1a", "p1b", "p2", "p3"]);

    await click(nativeToggle(viewA.host, "p2"));
    await click(nativeToggle(viewB.host, "p2"));
    await click(nativeToggle(viewC.host, "p2"));
    expect(clientLog).toEqual(plainLog);
    expect(shellLog).toEqual(plainLog);
    expect(visibleRowKeys(viewB.host)).toEqual(visibleRowKeys(viewA.host));
    expect(visibleRowKeys(viewC.host)).toEqual(visibleRowKeys(viewA.host));
  });

  it("defaultExpandAllRows + 分页:仅按当前筛选页初始化并保持 rc-table 前序 DFS 键序", async () => {
    const plainReported: Key[][] = [];
    const clientReported: Key[][] = [];
    const densityReported: Key[][] = [];

    viewA = await mount(<Table<Row> rowKey="id" columns={COLS} dataSource={TREE} pagination={{ pageSize: 2 }} expandable={{ defaultExpandAllRows: true, onExpandedRowsChange: (k) => plainReported.push([...k]) }} />);
    viewB = await mount(<MotionPolicy level="none"><ClientTable<Row> testId="dp1" rowKey="id" mobile="table" columns={COLS} rows={TREE} pagination={{ pageSize: 2 }} expandable={{ defaultExpandAllRows: true, onExpandedRowsChange: (k) => clientReported.push([...k]) }} /></MotionPolicy>);
    viewC = await mount(<MotionPolicy level="none"><DensityTable<Row> testId="dp2" rowKey="id" columns={COLS} dataSource={TREE} pagination={{ pageSize: 2 }} expandable={{ defaultExpandAllRows: true, onExpandedRowsChange: (k) => densityReported.push([...k]) }} /></MotionPolicy>);

    expect(visibleRowKeys(viewB.host)).toEqual(visibleRowKeys(viewA.host));
    expect(visibleRowKeys(viewC.host)).toEqual(visibleRowKeys(viewA.host));

    await click(anyToggle(viewA.host, "p1"));
    await click(anyToggle(viewB.host, "p1"));
    await click(anyToggle(viewC.host, "p1"));
    expect(plainReported).toEqual([["p1a", "p1a1", "p1b", "p2", "p2a"]]);
    expect(clientReported).toEqual(plainReported);
    expect(densityReported).toEqual(plainReported);
  });
});

describe("0.118 无动效与原生 antd 对等性:索引行键排序与 bigint 行键", () => {
  it("索引 rowKey + 排序 + expandedRowRender:点击排序后的首行展开正确明细行且回调同原生 antd", async () => {
    const pair: Row[] = [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }];
    const sortCols: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: (x, y) => x.name.localeCompare(y.name), defaultSortOrder: "descend" }];
    const plainLog: unknown[] = [];
    const clientLog: unknown[] = [];
    const renderDetail = (r: Row) => <span data-part="detail">{r.name}</span>;

    viewA = await mount(
      <Table<Row>
        rowKey={(_r, i) => String(i ?? 0)}
        columns={sortCols}
        dataSource={pair}
        pagination={false}
        expandable={{
          expandedRowRender: renderDetail,
          onExpand: (open, rec) => plainLog.push(["expand", open, rec.name]),
          onExpandedRowsChange: (k) => plainLog.push(["change", [...k]]),
        }}
      />,
    );
    viewB = await mount(
      <MotionPolicy level="none">
        <ClientTable<Row>
          testId="idx-sort"
          rowKey={(_r, i) => String(i ?? 0)}
          mobile="table"
          columns={sortCols}
          rows={pair}
          defaultSort={{ key: "name", order: "desc" }}
          pagination={false}
          expandable={{
            expandedRowRender: renderDetail,
            onExpand: (open, rec) => clientLog.push(["expand", open, rec.name]),
            onExpandedRowsChange: (k) => clientLog.push(["change", [...k]]),
          }}
        />
      </MotionPolicy>,
    );

    // 降序后首行(data-row-key="0")是 Beta,点它应展开 Beta 而非 Alpha
    expect(viewB.host.querySelector("tbody tr[data-row-key='0']")?.textContent).toContain("Beta");
    await click(anyToggle(viewA.host, "0"));
    await click(anyToggle(viewB.host, "0"));
    expect(viewA.host.querySelector("[data-part='detail']")?.textContent).toBe("Beta");
    expect(viewB.host.querySelector("[data-part='detail']")?.textContent).toBe("Beta");
    expect(clientLog).toEqual(plainLog);
  });

  it("bigint 行键:桌面与原生 antd 同样上报 bigint,切换至手机卡片后展开态与键类型一致", async () => {
    const bigRows: BigRow[] = [
      { id: 7n, name: "七号集团", children: [{ id: 70n, name: "七号子厂" }] },
      { id: 8n, name: "八号集团", children: [{ id: 80n, name: "八号子厂" }] },
    ];
    const plainKeys: Key[][] = [];
    const easyKeys: Key[][] = [];

    viewA = await mount(<Table<BigRow> rowKey="id" columns={BIG_COLS} dataSource={bigRows} pagination={false} expandable={{ onExpandedRowsChange: (k) => plainKeys.push([...k]) }} />);
    function BigHost() {
      const [compact, setCompact] = useState(false);
      return (
        <MotionPolicy level="none">
          <CompactLayoutProvider compact={compact}>
            <button type="button" data-test-id="switch" onClick={() => setCompact((v) => !v)}>switch</button>
            <ClientTable<BigRow> testId="big" rowKey="id" columns={BIG_COLS} rows={bigRows} pagination={false} expandable={{ onExpandedRowsChange: (k) => easyKeys.push([...k]) }} />
          </CompactLayoutProvider>
        </MotionPolicy>
      );
    }
    viewB = await mount(<BigHost />);

    await click(anyToggle(viewA.host, "7"));
    await click(anyToggle(viewB.host, "7"));
    expect(plainKeys).toEqual([[7n]]);
    expect(easyKeys).toEqual(plainKeys);
    expect(typeof easyKeys[0]![0]).toBe("bigint");

    // 切到手机卡片:7n 仍展开,在卡片上展开 8n 仍上报 bigint
    await click(viewB.host.querySelector<HTMLElement>("[data-test-id='switch']")!);
    expect(Array.from(viewB.host.querySelectorAll<HTMLElement>("li[data-row-key]")).map((el) => el.getAttribute("data-row-key"))).toEqual(["7", "70", "8"]);
    await click(viewB.host.querySelector<HTMLElement>("li[data-row-key='8'] [data-part='expand-toggle']")!);
    expect(easyKeys[1]).toEqual([7n, 8n]);
    expect(typeof easyKeys[1]![1]).toBe("bigint");
    expect(Array.from(viewB.host.querySelectorAll<HTMLElement>("li[data-row-key]")).map((el) => el.getAttribute("data-row-key"))).toEqual(["7", "70", "8", "80"]);
  });
});
