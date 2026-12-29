// @vitest-environment happy-dom
/**
 * 用户风险(表格容器收口后的几处回归):
 * - 不分页的长表自动虚拟后,宿主的普通合计行被 antd 静默丢掉;按序号取 key 的表在虚拟列表里全撞成一个 key;
 * - 手机卡片 `memo` 后,操作按钮停在旧的可用态(提交中、权限、余额不足变了,行与列没变);
 * - `actionsColumn` 的 `{ children, props }` 渲染结果被当成节点渲染直接崩,空渲染在卡片上留一条空动作行;
 * - 换了比较函数(随语言变的排序口径)卡片顺序不变;行被就地改过、筛选后只剩一页时停在空白页;
 *   两批不同的行拼出同一个指纹时页码不回第 1 页。
 */
import type { ColumnsType } from "antd/es/table";
import type { CompareFn } from "antd/es/table/interface";
import { act, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";

import { byTestId, click, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { filterSnapshotOf, useClientPaging, type ClientPaging } from "./client-table-paging";
import { actionsColumn } from "./column-presets";
import type { MobileColumn } from "./table-columns";
import { AUTO_VIRTUAL_ROWS, autoVirtualBlocked } from "./table-virtual";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
}

const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", width: 160 }];

function rowsOf(count: number, prefix = "r"): Row[] {
  return Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}`, name: `名称 ${index}` }));
}

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.body.innerHTML = "";
});

function virtualHolder(): Element | null {
  return view!.host.querySelector(".ant-table-tbody-virtual-holder");
}

describe("自动虚拟:合计与按序号取 key 的表不自动打开", () => {
  it("autoVirtualBlocked 认 summary 与任何函数 rowKey(含带缺省值的序号参数)", () => {
    expect(autoVirtualBlocked({ summary: () => null })).toBe(true);
    expect(autoVirtualBlocked({ rowKey: (_row: Row, index: number) => String(index) })).toBe(true);
    expect(autoVirtualBlocked({ rowKey: (_row: Row, index = 0) => String(index) })).toBe(true);
    expect(autoVirtualBlocked({ rowKey: (row: Row) => row.id })).toBe(true);
    expect(autoVirtualBlocked({ rowKey: "id" })).toBe(false);
    expect(autoVirtualBlocked({})).toBe(false);
  });

  it("ClientTable:给了 summary 或函数 rowKey 时不自动虚拟;字段名 rowKey 照常虚拟,函数 rowKey 显式 virtual 才虚拟", async () => {
    const rows = rowsOf(AUTO_VIRTUAL_ROWS + 50);
    const node = (extra: object) => <ClientTable<Row> testId="v" rowKey="id" mobile="table" columns={COLUMNS} rows={rows} pagination={false} {...extra} />;
    view = await mount(node({ summary: () => null }));
    expect(virtualHolder()).toBeNull();
    await view.rerender(node({ rowKey: (_row: Row, index = 0) => String(index) }));
    expect(virtualHolder()).toBeNull();
    await view.rerender(node({ rowKey: (row: Row) => row.id }));
    expect(virtualHolder()).toBeNull();
    await view.rerender(node({}));
    expect(virtualHolder()).not.toBeNull();
    await view.rerender(node({ rowKey: (row: Row) => row.id, virtual: true }));
    expect(virtualHolder()).not.toBeNull();
  });
});

describe("手机卡片:操作按钮跟着行外状态刷新", () => {
  const ROWS = rowsOf(2);

  function Host() {
    const [pending, setPending] = useState(false);
    return (
      <CompactLayoutProvider compact>
        <button type="button" data-test-id="toggle" onClick={() => setPending((value) => !value)} />
        <ClientTable<Row>
          testId="t"
          rowKey="id"
          columns={COLUMNS}
          rows={ROWS}
          actions={{
            title: "操作",
            items: (row) => [{ key: "handle", label: "处理", testId: `act-${row.id}`, disabled: pending }],
          }}
        />
      </CompactLayoutProvider>
    );
  }

  it("行、列都不变,只有 actions.items 读的状态变了:卡片重画", async () => {
    view = await mount(<Host />);
    expect(byTestId(view.host, "act-r0").hasAttribute("disabled")).toBe(false);
    await click(byTestId(view.host, "toggle"));
    expect(byTestId(view.host, "act-r0").hasAttribute("disabled")).toBe(true);
    await click(byTestId(view.host, "toggle"));
    expect(byTestId(view.host, "act-r1").hasAttribute("disabled")).toBe(false);
  });
});

describe("actionsColumn 的渲染结果", () => {
  it("有动作包进 row-actions;空动作且无说明留空;无动作时画弱化说明", () => {
    const row = { id: "a", name: "甲" };
    const column = actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "edit", label: "改" }] });
    const result = column.render!(undefined, row, 0) as { props: Record<string, unknown> };
    expect(result.props["data-part"]).toBe("row-actions");
    const empty = actionsColumn<Row>({ title: "操作" }, { items: () => [] });
    expect(empty.render!(undefined, row, 0)).toBeNull();
    const blankNote = actionsColumn<Row>({ title: "操作" }, { items: () => [], note: () => "" });
    expect(blankNote.render!(undefined, row, 0)).toBeNull();
  });

  it("桌面表格与卡片:无动作的行不出动作行;有说明的行显示弱化说明", async () => {
    const columns: MobileColumn<Row>[] = [
      { title: "名称", dataIndex: "name", key: "name" },
      actionsColumn<Row>(
        { title: "操作" },
        {
          testId: "ops",
          items: (row) => (row.id === "r0" ? [{ key: "edit", label: "改" }] : []),
          note: (row) => (row.id === "r1" ? "已锁定" : null),
        },
      ),
    ];
    view = await mount(<ClientTable<Row> testId="t" rowKey="id" mobile="table" columns={columns} rows={rowsOf(3)} />);
    expect(view.host.querySelectorAll("td [data-part='row-actions']")).toHaveLength(2);
    const note = view.host.querySelector<HTMLElement>("[data-test-id='ops-note']")!;
    expect(note.getAttribute("data-part")).toBe("row-action-text");
    expect(note.textContent).toBe("已锁定");
    expect(note.className).toContain("text-ink-soft");
    await view.rerender(
      <CompactLayoutProvider compact>
        <ClientTable<Row> testId="t" rowKey="id" columns={columns} rows={rowsOf(3)} />
      </CompactLayoutProvider>,
    );
    const cards = view.host.querySelectorAll("[data-test-id='t-cards-card']");
    expect(cards).toHaveLength(3);
    expect(cards[0]!.querySelector("[data-part='row-actions']")).not.toBeNull();
    expect(cards[2]!.querySelector("[data-part='row-actions']")).toBeNull();
  });
});

describe("手机卡片:换了比较函数就重排", () => {
  const ROWS: Row[] = [
    { id: "a", name: "甲" },
    { id: "b", name: "乙" },
    { id: "c", name: "丙" },
  ];
  const byId: CompareFn<Row> = (left, right) => left.id.localeCompare(right.id);
  const byIdReversed: CompareFn<Row> = (left, right) => right.id.localeCompare(left.id);

  const node = (sorter: CompareFn<Row>) => (
    <CompactLayoutProvider compact>
      <ClientTable<Row> testId="s" rowKey="id" columns={[{ title: "名称", dataIndex: "name", key: "name", sorter }]} rows={ROWS} sort={{ key: "name", order: "asc" }} />
    </CompactLayoutProvider>
  );

  function order(): (string | null)[] {
    return Array.from(view!.host.querySelectorAll("[data-test-id='s-cards-card']"), (card) => card.getAttribute("data-row-key"));
  }

  it("行、排序 key、方向都不变,只换比较函数", async () => {
    view = await mount(node(byId));
    expect(order()).toEqual(["a", "b", "c"]);
    await view.rerender(node(byIdReversed));
    expect(order()).toEqual(["c", "b", "a"]);
  });
});

describe("本地分页:结构化比较与按筛选后行数夹取", () => {
  let latest: ClientPaging = { page: 1, pageSize: 1 };
  let setter: ((next: ClientPaging) => void) | null = null;

  function Probe({ rows, columns = COLUMNS, pageSize = 1 }: { rows: readonly Row[]; columns?: ColumnsType<Row>; pageSize?: number }) {
    const [paging, setPaging] = useClientPaging(rows, columns, pageSize, "id", "cards");
    latest = paging;
    setter = setPaging;
    return null;
  }

  async function goTo(page: number, pageSize: number) {
    await act(async () => setter!({ page, pageSize }));
  }

  it("两批不同的行即使 key 拼起来一样也算换了一批 → 第 1 页", async () => {
    view = await mount(<Probe rows={[{ id: "a\u0000b", name: "1" }, { id: "c", name: "2" }]} />);
    await goTo(2, 1);
    expect(latest.page).toBe(2);
    await view.rerender(<Probe rows={[{ id: "a", name: "1" }, { id: "b\u0000c", name: "2" }]} />);
    expect(latest.page).toBe(1);
  });

  it("筛选快照:没选与选了空串不同,换了哪一列在筛也不同", () => {
    expect(filterSnapshotOf<Row>([{ key: "a", filteredValue: [] }])).toEqual([]);
    expect(filterSnapshotOf<Row>([{ key: "a", filteredValue: null }])).toEqual([]);
    expect(filterSnapshotOf<Row>([{ key: "a", filteredValue: [""] }])).toEqual([["a", [""]]]);
    expect(filterSnapshotOf<Row>([{ key: "b", filteredValue: ["x"] }])).not.toEqual(filterSnapshotOf<Row>([{ key: "a", filteredValue: ["x"] }]));
  });

  it("行就地改过、筛选只剩一页:页码夹到筛选后的末页", async () => {
    const filtered: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name", filteredValue: ["x"], onFilter: (value, row) => row.name.includes(String(value)) }];
    const all = Array.from({ length: 60 }, (_, index) => ({ id: `r${index}`, name: `x${index}` }));
    view = await mount(<Probe rows={all} columns={filtered} pageSize={20} />);
    await goTo(3, 20);
    expect(latest.page).toBe(3);
    const fewer = all.map((row, index) => (index < 18 ? row : { ...row, name: `y${index}` }));
    await view.rerender(<Probe rows={fewer} columns={filtered} pageSize={20} />);
    expect(latest.page).toBe(1);
  });
});
