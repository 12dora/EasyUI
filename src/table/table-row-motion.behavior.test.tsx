// @vitest-environment happy-dom
/**
 * 用户风险:列表里删掉 / 审批移出一行时,行直接消失、下面的行瞬间上跳;宿主只能自己写 keyframes + FLIP。
 * DensityTable / DataTable / ClientTable / 手机卡片的 `rowMotion` 要保证:开了才播(缺省行为不变),
 * 退场行原位留着、inert、播完才移除,宿主 onRow 的类名不被吃掉;DataTable 换成卡片时卡片同样生效;
 * 翻页(整页替换)不播;状态签名变了的行闪一次。
 */
import type { ColumnsType } from "antd/es/table";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { installReducedMotion, mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { DensityTable } from "./density-table";
import { ROW_ENTER_CLASS, ROW_EXIT_CLASS, ROW_FLASH_CLASS } from "./row-motion";
import { rowMotionOptions, type RowMotionProp } from "./row-motion-prop";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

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
  status?: string;
}

const A: Row = { id: "a", name: "甲公司" };
const B: Row = { id: "b", name: "乙公司" };
const C: Row = { id: "c", name: "丙公司" };
const COLUMNS: ColumnsType<Row> = [{ title: "名称", dataIndex: "name", key: "name" }];

function pageOf(items: Row[]): Page<Row> {
  return { items, page: 1, pageSize: 20, total: items.length };
}

function stubQuery(): TableQuery {
  const state = parseTableQuery("", { keys: [] });
  const noop = () => undefined;
  return {
    query: state,
    filtered: false,
    listParams: tableListParams(state),
    apply: noop,
    setSearch: noop,
    setFilter: noop,
    setSort: noop,
    setPage: noop,
    setPageSize: noop,
    reset: noop,
    toListParams: () => tableListParams(state),
  };
}

const QUERY = stubQuery();
const hostRow = (row: Row) => ({ className: `host-${row.id}` });

let view: MountedView | null = null;
beforeEach(() => installReducedMotion(false));
afterEach(async () => {
  await view?.unmount();
  view = null;
  installReducedMotion(false);
});

function compactFrame(compact: boolean, node: ReactNode) {
  return <CompactLayoutProvider compact={compact}>{node}</CompactLayoutProvider>;
}

function dataTable(items: Row[] | null, rowMotion?: RowMotionProp<Row>, compact = false) {
  return compactFrame(
    compact,
    <DataTable<Row> testId="list" columns={COLUMNS} page={items ? pageOf(items) : null} query={QUERY} labels={LABELS} rowKey="id" onRow={hostRow} rowMotion={rowMotion} />,
  );
}

function clientTable(rows: Row[], rowMotion?: RowMotionProp<Row>, compact = false) {
  return compactFrame(
    compact,
    <ClientTable<Row> testId="list" columns={COLUMNS} rows={rows} labels={LABELS} rowKey="id" onRow={hostRow} rowMotion={rowMotion} />,
  );
}

function keysIn(selector: string): (string | null)[] {
  return Array.from(view?.host.querySelectorAll(selector) ?? []).map((node) => node.getAttribute("data-row-key"));
}

function rowByKey(selector: string, key: string): HTMLElement {
  const node = view?.host.querySelector<HTMLElement>(`${selector}[data-row-key='${key}']`);
  if (!node) throw new Error(`缺少行 ${key}`);
  return node;
}

function animationEnd(element: Element, animationName: string): Promise<void> {
  return act(async () => {
    const event = new Event("animationend", { bubbles: true });
    Object.defineProperty(event, "animationName", { value: animationName });
    element.dispatchEvent(event);
  });
}

const TABLE_ROW = "tbody tr[data-row-key]";
const CARD = "li";

const OFF = { enter: false, exit: false, reorder: false };

describe("rowMotion 属性 → 钩子选项", () => {
  it("缺省 / false / 非本层形态全关,true 全部缺省,对象原样", () => {
    expect(rowMotionOptions(undefined)).toEqual(OFF);
    expect(rowMotionOptions(false)).toEqual(OFF);
    expect(rowMotionOptions(true)).toEqual({});
    expect(rowMotionOptions<Row>({ exit: false, reorder: false })).toEqual({ exit: false, reorder: false });
    expect(rowMotionOptions(true, false)).toEqual(OFF);
  });
});

describe("DataTable rowMotion", () => {
  it("缺省关闭:删掉的行立即消失", async () => {
    view = await mount(dataTable([A, B, C]));
    await view.rerender(dataTable([A, C]));
    expect(keysIn(TABLE_ROW)).toEqual(["a", "c"]);
  });

  it("开启后:删掉的行留在原位播退场、inert,宿主类名保留;动画结束才移除", async () => {
    view = await mount(dataTable([A, B, C], true));
    await view.rerender(dataTable([A, C], true));
    expect(keysIn(TABLE_ROW)).toEqual(["a", "b", "c"]);
    const leaving = rowByKey(TABLE_ROW, "b");
    expect(leaving.className.split(" ")).toEqual(expect.arrayContaining([ROW_EXIT_CLASS, "host-b"]));
    expect(leaving.hasAttribute("inert")).toBe(true);
    expect(rowByKey(TABLE_ROW, "a").className.split(" ")).not.toContain(ROW_EXIT_CLASS);
    await animationEnd(leaving, "eui-row-exit");
    expect(keysIn(TABLE_ROW)).toEqual(["a", "c"]);
  });

  it("翻页(整页替换)不播退场也不播入场;新增一行入场", async () => {
    view = await mount(dataTable([A, B], true));
    await view.rerender(dataTable([C], true));
    expect(keysIn(TABLE_ROW)).toEqual(["c"]);
    await view.rerender(dataTable([C, A], true));
    expect(rowByKey(TABLE_ROW, "a").className.split(" ")).toContain(ROW_ENTER_CLASS);
  });

  it("翻页时 page 先置 null 再到新页:旧页不播退场,新页里不混入旧行", async () => {
    view = await mount(dataTable([A, B], true));
    await view.rerender(dataTable(null, true));
    expect(keysIn(TABLE_ROW)).toEqual([]);
    await view.rerender(dataTable([C], true));
    expect(keysIn(TABLE_ROW)).toEqual(["c"]);
    expect(rowByKey(TABLE_ROW, "c").className.split(" ")).not.toContain(ROW_ENTER_CLASS);
  });

  it("状态签名变了的行闪一次", async () => {
    const flash: RowMotionProp<Row> = { flash: (row) => row.status };
    view = await mount(dataTable([{ ...A, status: "待审" }, B], flash));
    await view.rerender(dataTable([{ ...A, status: "已审" }, B], flash));
    expect(rowByKey(TABLE_ROW, "a").className.split(" ")).toContain(ROW_FLASH_CLASS);
    expect(rowByKey(TABLE_ROW, "b").className.split(" ")).not.toContain(ROW_FLASH_CLASS);
  });

  it("卡片形态同样生效(DataTable 转给 TableCards)", async () => {
    view = await mount(dataTable([A, B, C], true, true));
    await view.rerender(dataTable([A, C], true, true));
    expect(keysIn(`${CARD}[data-row-key]`)).toEqual(["a", "b", "c"]);
    const leaving = rowByKey(CARD, "b");
    expect(leaving.className.split(" ")).toEqual(expect.arrayContaining([ROW_EXIT_CLASS, "host-b"]));
    await animationEnd(leaving, "eui-row-exit");
    expect(keysIn(`${CARD}[data-row-key]`)).toEqual(["a", "c"]);
  });
});

describe("ClientTable rowMotion", () => {
  it("缺省关闭", async () => {
    view = await mount(clientTable([A, B, C]));
    await view.rerender(clientTable([A, C]));
    expect(keysIn(TABLE_ROW)).toEqual(["a", "c"]);
  });

  it("筛选到 0 行:表格与卡片都不播退场", async () => {
    view = await mount(clientTable([A, B, C], true));
    await view.rerender(clientTable([], true));
    expect(keysIn(TABLE_ROW)).toEqual([]);
    await view.unmount();

    view = await mount(clientTable([A, B, C], true, true));
    await view.rerender(clientTable([], true, true));
    expect(keysIn(`${CARD}[data-row-key]`)).toEqual([]);
  });

  it("开启后表格与卡片都先播退场", async () => {
    view = await mount(clientTable([A, B, C], true));
    await view.rerender(clientTable([A, C], true));
    expect(rowByKey(TABLE_ROW, "b").className.split(" ")).toContain(ROW_EXIT_CLASS);
    await view.unmount();

    view = await mount(clientTable([A, B, C], true, true));
    await view.rerender(clientTable([A, C], true, true));
    expect(rowByKey(CARD, "b").className.split(" ")).toContain(ROW_EXIT_CLASS);
  });

  it("受控口径:exit.rowKeys 里的行播退场,结束后回调", async () => {
    const exited: unknown[] = [];
    const options: RowMotionProp<Row> = { exit: { rowKeys: ["b"], onExited: (key) => exited.push(key) } };
    view = await mount(clientTable([A, B, C], options));
    const leaving = rowByKey(TABLE_ROW, "b");
    expect(leaving.className.split(" ")).toContain(ROW_EXIT_CLASS);
    await animationEnd(leaving, "eui-row-exit");
    expect(exited).toEqual(["b"]);
  });
});

function densityTable(rows: Row[], rowMotion?: RowMotionProp<Row>) {
  return (
    <DensityTable<Row>
      testId="dense"
      columns={COLUMNS}
      dataSource={rows}
      rowKey="id"
      onRow={hostRow}
      rowMotion={rowMotion}
      pagination={false}
      expandable={{ expandedRowRender: (row) => `明细 ${row.name}`, expandedRowKeys: ["b"] }}
    />
  );
}

describe("DensityTable rowMotion", () => {
  it("退场规格同时写到表格根节点(--eui-row-exit-*),退场行带走的展开行与退场行同一时长", async () => {
    const custom: RowMotionProp<Row> = { motion: { duration: 0.08 } };
    view = await mount(densityTable([A, B, C], custom));
    const root = view.host.querySelector<HTMLElement>("[data-test-id='dense']")!;
    await view.rerender(densityTable([A, C], custom));
    const leaving = rowByKey(TABLE_ROW, "b");
    expect(root.style.getPropertyValue("--eui-row-exit-duration")).toBe("80ms");
    expect(leaving.style.getPropertyValue("--easy-motion-duration")).toBe("80ms");
    await view.rerender(densityTable([A, C], { motion: "none" }));
    expect(root.style.getPropertyValue("--eui-row-exit-duration")).toBe("");
  });

  it("缺省关闭;开启后退场行与它展开的明细行一起留着(明细行紧跟其后,由 table.css 相邻选择器一起淡出)", async () => {
    view = await mount(densityTable([A, B, C]));
    await view.rerender(densityTable([A, C]));
    expect(keysIn(TABLE_ROW)).toEqual(["a", "c"]);
    await view.unmount();

    view = await mount(densityTable([A, B, C], true));
    await view.rerender(densityTable([A, C], true));
    const leaving = rowByKey(TABLE_ROW, "b");
    expect(leaving.className.split(" ")).toEqual(expect.arrayContaining([ROW_EXIT_CLASS, "host-b"]));
    expect(leaving.nextElementSibling?.classList.contains("ant-table-expanded-row")).toBe(true);
    await animationEnd(leaving, "eui-row-exit");
    expect(keysIn(TABLE_ROW)).toEqual(["a", "c"]);
  });
});
