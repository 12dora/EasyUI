// @vitest-environment happy-dom
/**
 * 用户风险:宿主要按当前排序做事(导出同序、记住用户的排序、联动统计),可表格的排序状态看不见、
 * 也设不进去;或者表头与手机卡片只有一条路径会通知宿主,换个设备就漏掉。
 */
import type { ColumnsType } from "antd/es/table";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { byTestId, change, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable, type ClientTableBaseProps } from "./client-table";
import { DataTable } from "./data-table";
import { parseTableQuery, tableListParams, type TableQuery, type TableQueryPatch, type TableSort } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [
  { id: "b", name: "乙" },
  { id: "a", name: "甲" },
  { id: "c", name: "丙" },
];

const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "id", key: "id", sorter: (left, right) => left.id.localeCompare(right.id) }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

async function render(node: ReactNode, compact = false): Promise<HTMLElement> {
  view = await mount(<CompactLayoutProvider compact={compact}>{node}</CompactLayoutProvider>);
  return view.host;
}

function table(extra: Partial<ClientTableBaseProps<Row>> = {}): ReactNode {
  return <ClientTable<Row> testId="t" rowKey="id" columns={COLUMNS} rows={ROWS} pagination={false} locale="zh-CN" {...extra} />;
}

/** 桌面表格 / 手机卡片上当前的行序。 */
function order(host: HTMLElement): string[] {
  return Array.from(host.querySelectorAll("tbody > tr[data-row-key], [data-test-id='t-cards-card'][data-row-key]")).map((row) => row.getAttribute("data-row-key") ?? "");
}

async function clickHeader(host: HTMLElement): Promise<void> {
  const header = host.querySelector("th.ant-table-column-has-sorters");
  if (!header) throw new Error("Missing sortable header");
  await click(header);
}

async function pick(host: HTMLElement, value: string): Promise<void> {
  const select = byTestId(host, "t-cards-sort") as HTMLSelectElement;
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(select, value);
  await change(select);
}

describe("ClientTable 排序状态 — 表头路径", () => {
  it("非受控:点表头排行并回调 onSortChange,第三次点击翻向(与 DataTable 同一口径)", async () => {
    const onSortChange = vi.fn();
    const host = await render(table({ onSortChange }));
    await clickHeader(host);
    expect(onSortChange).toHaveBeenLastCalledWith({ key: "id", order: "asc" });
    expect(order(host)).toEqual(["a", "b", "c"]);
    await clickHeader(host);
    expect(onSortChange).toHaveBeenLastCalledWith({ key: "id", order: "desc" });
    expect(order(host)).toEqual(["c", "b", "a"]);
    await clickHeader(host);
    expect(onSortChange).toHaveBeenLastCalledWith({ key: "id", order: "asc" });
    expect(order(host)).toEqual(["a", "b", "c"]);
  });

  it("defaultSort:首屏就按它排,表头箭头同步", async () => {
    const host = await render(table({ defaultSort: { key: "id", order: "desc" } }));
    expect(order(host)).toEqual(["c", "b", "a"]);
    expect(host.querySelector("th[aria-sort='descending']")).not.toBeNull();
  });

  it("受控:宿主不更新 sort 时点击只回调、不改行序;宿主改 sort(含清空)表格跟着变", async () => {
    const onSortChange = vi.fn();
    const host = await render(table({ sort: { key: "id", order: "asc" }, onSortChange }));
    expect(order(host)).toEqual(["a", "b", "c"]);
    await clickHeader(host);
    expect(onSortChange).toHaveBeenLastCalledWith({ key: "id", order: "desc" });
    expect(order(host)).toEqual(["a", "b", "c"]);
    await view?.rerender(<CompactLayoutProvider compact={false}>{table({ sort: null, onSortChange })}</CompactLayoutProvider>);
    expect(order(host)).toEqual(["b", "a", "c"]);
    expect(host.querySelector("th[aria-sort]")).toBeNull();
  });
});

describe("ClientTable 排序状态 — 无 key 的可排序列", () => {
  // 只有 render + sorter,没有 dataIndex / key:认不出是哪一列,由 antd 本地排序,不上报。
  const KEYLESS: ColumnsType<Row> = [
    ...COLUMNS,
    { title: "倒序", render: (_value: unknown, row: Row) => row.name, sorter: (left: Row, right: Row) => right.id.localeCompare(left.id) },
  ];

  it("点无 key 列:antd 本地排行、不回调;再点有 key 列恢复受控并回调", async () => {
    const onSortChange = vi.fn();
    const host = await render(table({ columns: KEYLESS, onSortChange }));
    const headers = host.querySelectorAll("th.ant-table-column-has-sorters");
    expect(headers).toHaveLength(2);
    await click(headers[1]!);
    expect(order(host)).toEqual(["c", "b", "a"]);
    expect(onSortChange).not.toHaveBeenCalled();
    await click(host.querySelectorAll("th.ant-table-column-has-sorters")[0]!);
    expect(onSortChange).toHaveBeenLastCalledWith({ key: "id", order: "asc" });
    expect(order(host)).toEqual(["a", "b", "c"]);
  });

  it("无 key 列不进卡片排序下拉", async () => {
    const host = await render(table({ columns: KEYLESS }), true);
    const values = Array.from((byTestId(host, "t-cards-sort") as HTMLSelectElement).options).map((option) => option.value);
    expect(values).toEqual(["", "id:asc", "id:desc"]);
  });
});

describe("ClientTable 排序状态 — 手机卡片路径", () => {
  it("非受控:卡片排序下拉回调 onSortChange 并排卡片;选「排序」空项回调 null", async () => {
    const onSortChange = vi.fn();
    const host = await render(table({ onSortChange }), true);
    await pick(host, "id:desc");
    expect(onSortChange).toHaveBeenLastCalledWith({ key: "id", order: "desc" });
    expect(order(host)).toEqual(["c", "b", "a"]);
    await pick(host, "");
    expect(onSortChange).toHaveBeenLastCalledWith(null);
    expect(order(host)).toEqual(["b", "a", "c"]);
  });

  it("受控:下拉显示宿主的 sort,宿主接住回调后卡片与表格读同一份值", async () => {
    const seen: (TableSort | null)[] = [];
    function Host({ compact }: { compact: boolean }) {
      const [sort, setSort] = useState<TableSort | null>({ key: "id", order: "asc" });
      return (
        <CompactLayoutProvider compact={compact}>
          {table({
            sort,
            onSortChange: (next) => {
              seen.push(next);
              setSort(next);
            },
          })}
        </CompactLayoutProvider>
      );
    }
    view = await mount(<Host compact />);
    const host = view.host;
    expect((byTestId(host, "t-cards-sort") as HTMLSelectElement).value).toBe("id:asc");
    await pick(host, "id:desc");
    expect(seen).toEqual([{ key: "id", order: "desc" }]);
    expect(order(host)).toEqual(["c", "b", "a"]);
    await view.rerender(<Host compact={false} />);
    expect(order(host)).toEqual(["c", "b", "a"]);
    expect(host.querySelector("th[aria-sort='descending']")).not.toBeNull();
  });
});

describe("DataTable 排序状态 — query 是唯一来源", () => {
  function stubQuery(raw: string, applied: TableQueryPatch[]): TableQuery {
    const state = parseTableQuery(raw, { keys: [] });
    const noop = () => undefined;
    return {
      query: state,
      filtered: false,
      listParams: tableListParams(state),
      apply: (patch) => applied.push(patch),
      setSearch: noop,
      setFilter: noop,
      setSort: noop,
      setPage: noop,
      setPageSize: noop,
      reset: noop,
      toListParams: () => tableListParams(state),
    };
  }

  it("卡片下拉读 query.sort(列上没写 sortOrder 也一样),改动写回 query", async () => {
    const applied: TableQueryPatch[] = [];
    const columns: ColumnsType<Row> = [{ title: "名称", dataIndex: "id", key: "id", sorter: true }];
    const host = await render(
      <DataTable<Row>
        testId="t"
        rowKey="id"
        columns={columns}
        query={stubQuery("sort=id%3Aasc", applied)}
        page={{ items: ROWS, page: 1, pageSize: 20, total: 3 }}
      />,
      true,
    );
    expect((byTestId(host, "t-cards-sort") as HTMLSelectElement).value).toBe("id:asc");
    await pick(host, "id:desc");
    expect(applied).toEqual([{ sort: { key: "id", order: "desc" } }]);
  });
});
