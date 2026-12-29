// @vitest-environment happy-dom
/**
 * 用户风险:手机卡片里展开 / 收起子卡片延迟卸载导致 DOM 与状态分叉,或展开 / 收起无动效。
 * 手机卡片与桌面表格共用无状态 `useTableExpandMotion`:收起立即从 DOM 移除(无离开态、无延迟卸载),
 * 用户切换后通过 WAAPI 驱动下方卡片平移、新增分支淡入与列表盒高过渡;动效关闭时无动画。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { click, installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import type { DataTableLabels } from "./data-table";
import { TableCards } from "./table-cards";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = {
  search: "检索",
  reset: "重置",
  filter: "筛选",
  sortAsc: "升序",
  sortDesc: "降序",
  empty: "暂无数据",
  pageSize: "条/页",
};

interface Row {
  id: string;
  name: string;
  children?: Row[];
}

const ROWS: Row[] = [
  { id: "p1", name: "华东区", children: [{ id: "c1", name: "上海" }] },
  { id: "p2", name: "华北区", children: [{ id: "c2", name: "北京" }] },
];

const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
  vi.restoreAllMocks();
});

async function renderCards() {
  view = await mount(<TableCards<Row> testId="list" rowKey="id" labels={LABELS} columns={COLUMNS} rows={ROWS} expandable={{ defaultExpandedRowKeys: ["p1"] }} />);
}

function branch(parent: string): HTMLElement | null {
  return view!.host.querySelector<HTMLElement>(`[data-part='card-children'][data-parent-key='${parent}']`);
}

function toggleOf(key: string): HTMLElement {
  const toggle = view!.host.querySelector<HTMLElement>(`[data-test-id='list-cards-card'][data-row-key='${key}'] [data-part='expand-toggle']`);
  if (!toggle) throw new Error(`no toggle ${key}`);
  return toggle;
}

describe("TableCards 子卡片无状态展开 / 收起", () => {
  it("首屏展开直接渲染子卡片,收起立即从 DOM 移除(无离开态、无延迟卸载)", async () => {
    await renderCards();
    expect(branch("p1")?.querySelector("[data-row-key='c1']")).not.toBeNull();
    await click(toggleOf("p1"));
    expect(branch("p1")).toBeNull();
  });

  it("展开立即挂载子卡片,不包 CollapseReveal", async () => {
    await renderCards();
    await click(toggleOf("p2"));
    const opened = branch("p2");
    expect(opened?.querySelector("[data-row-key='c2']")).not.toBeNull();
    expect(opened?.querySelector(".easy-collapse")).toBeNull();
  });

  it("减少动态:行为与常规完全一致,收起立即卸载", async () => {
    installReducedMotion(true);
    await renderCards();
    await click(toggleOf("p1"));
    expect(branch("p1")).toBeNull();
  });
});
