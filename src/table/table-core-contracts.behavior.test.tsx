// @vitest-environment happy-dom
/**
 * 用户风险:四张表格(DataTable / ClientTable / DataTableShell / DensityTable)各说各话 ——
 * 排序 key、第三次点击、分页器外观、自动虚拟、合计分组、根节点钩子不一致,宿主换一张表就踩坑;
 * 函数 `rowKey(record, index)` 在行动画里拿不到序号;越界页码先画一帧「暂无数据」。
 */
import type { ColumnsType } from "antd/es/table";
import type { SorterResult } from "antd/es/table/interface";
import { useRef, type RefObject } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { actionsColumn, COLUMN_WIDTH } from "./column-presets";
import { DataTable } from "./data-table";
import { cardsPager, tablePager } from "./data-table-pager";
import { DataTableShell } from "./data-table-shell";
import { SORT_DIRECTIONS_FLIP, sorterSort, sorterSortString } from "./data-table-sort";
import { DensityTable } from "./density-table";
import { useTableRowMotion } from "./row-motion-prop";
import { parseSort, parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";
import type { MobileColumn } from "./table-columns";
import { clientTotals, filteredTotals } from "./table-totals";
import { AUTO_VIRTUAL_ROWS, autoVirtualBlocked, resolveVirtual } from "./table-virtual";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  amount: string;
  currency: string;
}

function rowsOf(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({ id: `r${index}`, name: `行 ${index}`, amount: "1.10", currency: index % 2 === 0 ? "CNY" : "USD" }));
}

const COLUMNS: ColumnsType<Row> = [
  { title: "名称", dataIndex: "name", key: "name", width: 200 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 120 },
];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function stubQuery(page = 1, setPage: (page: number) => void = () => undefined): TableQuery {
  const state = { ...parseTableQuery("", { keys: [] }), page };
  const noop = () => undefined;
  return {
    query: state,
    filtered: false,
    listParams: tableListParams(state),
    apply: noop,
    setSearch: noop,
    setFilter: noop,
    setSort: noop,
    setPage,
    setPageSize: noop,
    reset: noop,
    toListParams: () => tableListParams(state),
  };
}

describe("排序 key 与第三次点击(三张表同一口径)", () => {
  it("嵌套 dataIndex 拼成 a.b,没有 dataIndex 取 columnKey;多列串每段 parseSort 读得回", () => {
    const nested = { field: ["owner", "name"], columnKey: "owner", order: "ascend" } as SorterResult<Row>;
    const keyOnly = { columnKey: "updatedAt", order: "descend" } as SorterResult<Row>;
    expect(sorterSort<Row>(nested)).toEqual({ key: "owner.name", order: "asc" });
    const joined = sorterSortString<Row>([nested, keyOnly]);
    expect(joined).toBe("owner.name:asc,updatedAt:desc");
    expect(parseSort(joined)).toEqual({ key: "owner.name", order: "asc" });
    expect(parseSort("updatedAt:desc")).toEqual({ key: "updatedAt", order: "desc" });
  });

  it("antd 报「清空」时按当前排序翻向;表头方向循环没有「取消」档", () => {
    const cleared = { order: undefined } as SorterResult<Row>;
    expect(sorterSort<Row>(cleared, { key: "name", order: "desc" })).toEqual({ key: "name", order: "asc" });
    expect(SORT_DIRECTIONS_FLIP).toEqual(["ascend", "descend", "ascend"]);
  });

  it("DataTableShell 表头第三次点击翻向,不报 null", async () => {
    const onSortChange = vi.fn();
    const columns: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", sorter: true }];
    view = await mount(<DataTableShell<Row> testId="shell" rowKey="id" columns={columns} dataSource={rowsOf(3)} onSortChange={onSortChange} />);
    const header = () => view!.host.querySelector<HTMLElement>("th.ant-table-column-has-sorters")!;
    await click(header());
    await click(header());
    await click(header());
    expect(onSortChange.mock.calls.map(([value]) => value)).toEqual(["name:asc", "name:desc", "name:asc"]);
  });
});

describe("分页器映射", () => {
  it("同一份外观:右下角、页大小档位、文案;本地分页小号且单页隐藏", () => {
    const server = tablePager({ current: 2, pageSize: 20, total: 90, pageSizeLabel: "条/页" });
    expect(server).toMatchObject({ current: 2, pageSize: 20, total: 90, showSizeChanger: true, placement: ["bottomEnd"], locale: { items_per_page: "条/页" } });
    expect(server.hideOnSinglePage).toBeUndefined();
    const local = tablePager({ current: 1, pageSize: 20, pageSizeLabel: "/ page", local: true, showSizeChanger: false });
    expect(local).toMatchObject({ size: "small", hideOnSinglePage: true, showSizeChanger: false });
    expect("total" in local).toBe(false);
    const onChange = () => undefined;
    expect(cardsPager({ current: 3, pageSize: 10, total: 40 }, onChange)).toEqual({ current: 3, pageSize: 10, total: 40, onChange });
    expect(cardsPager({ current: 3, pageSize: 10 }, onChange)).toEqual({ current: 3, pageSize: 10, onChange });
  });
});

describe("rowMotion 的函数 rowKey 拿到序号", () => {
  function Probe({ rows, rowKey }: { rows: Row[]; rowKey: (row: Row, index?: number) => string }) {
    const ref = useRef<HTMLUListElement>(null);
    const motion = useTableRowMotion<Row>(rows, { rowKey, prop: true, containerRef: ref as RefObject<HTMLElement | null> });
    return (
      <ul ref={ref}>
        {motion.rows.map((row, index) => (
          <li key={rowKey(row, index)} data-row-key={rowKey(row, index)} {...motion.rowProps(row)} />
        ))}
      </ul>
    );
  }

  it("(record, index) 两个参数都传到,序号是行在列表里的位置", async () => {
    const seen: (number | undefined)[] = [];
    const rowKey = (row: Row, index?: number) => {
      seen.push(index);
      return `${row.name}-${index}`;
    };
    view = await mount(<Probe rows={rowsOf(3)} rowKey={rowKey} />);
    expect(seen).not.toContain(undefined);
    expect(new Set(seen)).toEqual(new Set([0, 1, 2]));
  });
});

describe("合计:按币种分组 O(n),只对筛选后的行", () => {
  const amount: MobileColumn<Row> = { title: "金额", key: "amount", dataIndex: "amount", aggregate: "sum", aggregateCurrency: (row) => row.currency };

  it("大列表分组求和与逐行一致", () => {
    expect(clientTotals(rowsOf(5000), [amount])).toEqual({ amount: { CNY: "2750.00", USD: "2750.00" } });
  });

  it("没有求和列时不跑表头筛选;有求和列时只算筛选后的行", () => {
    const onFilter = vi.fn((value: unknown, row: Row) => row.currency === value);
    const filtered: MobileColumn<Row> = { title: "币种", key: "currency", dataIndex: "currency", filteredValue: ["USD"], onFilter };
    expect(filteredTotals(rowsOf(10), [filtered])).toBeUndefined();
    expect(onFilter).not.toHaveBeenCalled();
    expect(filteredTotals(rowsOf(10), [filtered, amount])).toEqual({ amount: { USD: "5.50" } });
  });
});

describe("自动虚拟滚动", () => {
  it("resolveVirtual:宿主给了就照它;不分页 + 超过阈值 + 无冲突功能才自动", () => {
    const base = { virtual: undefined, paged: false, rowCount: AUTO_VIRTUAL_ROWS + 1, unsupported: false };
    expect(resolveVirtual(base)).toBe(true);
    expect(resolveVirtual({ ...base, rowCount: AUTO_VIRTUAL_ROWS })).toBeUndefined();
    expect(resolveVirtual({ ...base, paged: true })).toBeUndefined();
    expect(resolveVirtual({ ...base, unsupported: true })).toBeUndefined();
    expect(resolveVirtual({ ...base, virtual: false })).toBe(false);
    expect(resolveVirtual({ ...base, rowCount: 3, virtual: { height: 200 } })).toEqual({ height: 200 });
    expect(autoVirtualBlocked({ sortable: { onReorder: () => undefined } })).toBe(true);
    expect(autoVirtualBlocked({ rowMotion: true })).toBe(true);
    expect(autoVirtualBlocked({ antdProps: { components: {} } })).toBe(true);
    expect(autoVirtualBlocked({ rowMotion: false, antdProps: {} })).toBe(false);
  });

  it("ClientTable 不分页 + 250 行自动虚拟;virtual={false} 关掉;分页或行少时不虚拟", async () => {
    const node = (extra: object, count = 250) => (
      <ClientTable<Row> testId="auto" rowKey="id" mobile="table" columns={COLUMNS} rows={rowsOf(count)} pagination={false} {...extra} />
    );
    view = await mount(node({}));
    expect(view.host.querySelector(".ant-table-tbody-virtual-holder")).not.toBeNull();
    await view.rerender(node({ virtual: false }));
    expect(view.host.querySelector(".ant-table-tbody-virtual-holder")).toBeNull();
    await view.rerender(node({}, 50));
    expect(view.host.querySelector(".ant-table-tbody-virtual-holder")).toBeNull();
    await view.rerender(node({ rowMotion: true }));
    expect(view.host.querySelector(".ant-table-tbody-virtual-holder")).toBeNull();
    await view.rerender(node({ pagination: undefined }));
    expect(view.host.querySelector(".ant-table-tbody-virtual-holder")).toBeNull();
  });
});

describe("根节点与 API 收口", () => {
  it("四张表的根都带 data-part=\"table-root\"(DataTable 卡片形态同样)", async () => {
    const page: Page<Row> = { items: rowsOf(2), page: 1, pageSize: 20, total: 2 };
    view = await mount(
      <>
        <DataTable<Row> testId="dt" rowKey="id" columns={COLUMNS} page={page} query={stubQuery()} mobile="table" />
        <ClientTable<Row> testId="ct" rowKey="id" columns={COLUMNS} rows={rowsOf(2)} mobile="table" />
        <DataTableShell<Row> testId="sh" rowKey="id" columns={COLUMNS} dataSource={rowsOf(2)} />
        <DensityTable<Row> testId="de" rowKey="id" columns={COLUMNS} dataSource={rowsOf(2)} pagination={false} />
      </>,
    );
    for (const id of ["dt", "ct", "sh", "de"]) {
      expect(view.host.querySelector(`[data-test-id='${id}']`)?.getAttribute("data-part")).toBe("table-root");
    }
  });

  it("actions 属性生成的就是 actionsColumn:宽度档位、row-actions 容器", async () => {
    const page: Page<Row> = { items: rowsOf(1), page: 1, pageSize: 20, total: 1 };
    view = await mount(
      <ClientTable<Row> testId="ct" rowKey="id" columns={COLUMNS} rows={page.items} mobile="table" actions={{ title: "操作", width: "two", testId: "ops", items: (row) => [{ key: "open", label: row.name }] }} />,
    );
    const cell = view.host.querySelector("[data-part='row-actions'][data-test-id='ops']");
    expect(cell?.textContent).toBe("行 0");
    const column = actionsColumn<Row>({ title: "操作" }, { items: () => [], width: "two" });
    expect(column.width).toBe(COLUMN_WIDTH.actions.two);
  });

  it("DataTable 页码越界:不画空状态,拉回末页", async () => {
    const setPage = vi.fn();
    const page: Page<Row> = { items: [], page: 5, pageSize: 20, total: 25 };
    view = await mount(<DataTable<Row> testId="dt" rowKey="id" columns={COLUMNS} page={page} query={stubQuery(5, setPage)} mobile="table" />);
    expect(view.host.querySelector("[data-test-id='dt-empty']")).toBeNull();
    expect(setPage).toHaveBeenCalledWith(2);
  });
});
