// @vitest-environment happy-dom
/**
 * 用户风险:宿主常写 `rows={list ?? []}` / `rows={[...rows]}` / `rows={x.map(...)}`,每次渲染都是新数组。
 * 本地页码若按数组身份判断「换了一批行」,每次父组件渲染都会在渲染期改状态、多跑一趟(严重时循环),
 * 用户翻到的页也可能被冲回第 1 页。这里钉住:内容不变 → 不改状态、页码保留;内容变了才重算。
 */
import type { ColumnsType } from "antd/es/table";
import { Profiler, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { useClientPaging } from "./client-table-paging";
import { filterRows } from "./table-cards-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = Array.from({ length: 45 }, (_, index) => ({ id: `r${index}`, name: `行 ${index}` }));
const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

let probeRenders = 0;

/** 只挂分页钩子:每次父组件渲染给一个新数组。 */
function PagingProbe({ rows }: { rows: readonly Row[] }) {
  probeRenders += 1;
  const [paging] = useClientPaging(rows, COLUMNS, 20, "id", "table");
  return <span data-test-id="page">{paging.page}</span>;
}

describe("useClientPaging — 按内容比较行", () => {
  it("新数组、同内容:不在渲染期改状态(每次父渲染只跑一趟)", async () => {
    probeRenders = 0;
    view = await mount(<PagingProbe rows={[...ROWS]} />);
    const afterMount = probeRenders;
    for (let round = 0; round < 3; round += 1) await view.rerender(<PagingProbe rows={[...ROWS]} />);
    expect(probeRenders - afterMount).toBe(3);
  });

  it("内容真的变了(换了一批 key)才重算", async () => {
    probeRenders = 0;
    view = await mount(<PagingProbe rows={ROWS} />);
    const before = probeRenders;
    await view.rerender(<PagingProbe rows={ROWS.map((row) => ({ ...row, id: `x-${row.id}` }))} />);
    // 渲染期调整一次状态 = 这一轮多跑一趟,之后收敛。
    expect(probeRenders - before).toBe(2);
  });
});

describe("ClientTable — 父组件每次渲染给新数组", () => {
  function Host() {
    const [tick, setTick] = useState(0);
    return (
      <>
        <button type="button" data-test-id="bump" onClick={() => setTick((value) => value + 1)}>
          {tick}
        </button>
        <ClientTable<Row> testId="t" rowKey="id" mobile="table" columns={COLUMNS} rows={ROWS.map((row) => row)} />
      </>
    );
  }

  it("翻到第 2 页后父组件重渲染:页码保留,提交次数有界", async () => {
    let commits = 0;
    view = await mount(
      <Profiler id="host" onRender={() => (commits += 1)}>
        <Host />
      </Profiler>,
    );
    await click(view.host.querySelector<HTMLElement>(".ant-pagination-item-2")!);
    expect(view.host.querySelector(".ant-pagination-item-active")?.textContent).toBe("2");
    const before = commits;
    for (let round = 0; round < 3; round += 1) await click(byTestId(view.host, "bump"));
    expect(view.host.querySelector(".ant-pagination-item-active")?.textContent).toBe("2");
    // 每次点击一次提交(antd 内部的布局 effect 可能再补一次),不会随渲染无限增长。
    expect(commits - before).toBeLessThanOrEqual(6);
  });
});

describe("ClientTable — 选项值是数字的表头筛选", () => {
  interface StatusRow {
    id: string;
    status: number;
  }

  const STATUS_ROWS: StatusRow[] = Array.from({ length: 50 }, (_, index) => ({ id: `s${index}`, status: index < 40 ? 1 : 2 }));
  const STATUS_COLUMNS: ColumnsType<StatusRow> = [
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      filters: [
        { value: 1, text: "启用" },
        { value: 2, text: "停用" },
      ],
      filteredValue: [1],
      onFilter: (value, row) => value === row.status,
    },
  ];

  it("桌面表格:筛出 40 行、每页 20 行时可以翻到第 2 页(不被夹回第 1 页)", async () => {
    view = await mount(<ClientTable<StatusRow> testId="t" rowKey="id" mobile="table" columns={STATUS_COLUMNS} rows={STATUS_ROWS} />);
    await click(view.host.querySelector<HTMLElement>(".ant-pagination-item-2")!);
    expect(view.host.querySelector(".ant-pagination-item-active")?.textContent).toBe("2");
    expect(view.host.querySelectorAll(".ant-table-tbody tr.ant-table-row")).toHaveLength(20);
  });

  it("卡片判定函数拿到选项原值:数字 1 而不是字符串", () => {
    const seen: unknown[] = [];
    const columns: ColumnsType<StatusRow> = [{ ...STATUS_COLUMNS[0], onFilter: (value, row) => (seen.push(value), value === row.status) }];
    expect(filterRows(STATUS_ROWS, columns)).toHaveLength(40);
    expect(seen.every((value) => value === 1)).toBe(true);
  });
});
