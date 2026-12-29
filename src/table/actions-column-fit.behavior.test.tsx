// @vitest-environment happy-dom
/**
 * 用户风险：表格操作列 `actionsColumn` 过去按固定像素档位画宽，宿主硬写 80/88/90px 或按钮多/文案长时按钮溢出或折行。
 * 钉住：
 * 1. `[data-part="row-actions"]` 永远 `inline-flex flex-nowrap items-center whitespace-nowrap`(表头与单元格居中)（CSS + class）；
 * 2. 列宽 = `max(档位或宿主数字下限, 实测内容 + 格边距)`；数字 `width` 是下限不是上限，除非显式传 `maxWidth`；
 * 3. 非权重表（无数据列 `fit` / `grow`）里操作列照样实测且不把整表强切为 `tableLayout="fixed"`；
 * 4. 保持 `fixed: "right"` 与旧档位 API 兼容；手机卡片模式下允许回落换行不横向撑爆。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { actionsColumn } from "./column-preset-actions";
import { COLUMN_WIDTH } from "./column-preset-base";
import { DataTable, type DataTableLabels } from "./data-table";
import { applyColumnState, type ColumnState } from "./column-state";
import { DataTableShell } from "./data-table-shell";
import { DensityTable } from "./density-table";
import { actionsFitWidth, listActionsFittedColumns } from "./table-column-layout";
import { withEllipsis, type MobileColumn } from "./table-columns";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LABELS: DataTableLabels = { search: "搜索", reset: "重置", filter: "筛选", sortAsc: "升序", sortDesc: "降序", empty: "暂无数据", pageSize: "条/页" };

interface Row {
  id: string;
  name: string;
  actionText: string;
}

function makeRect(width: number): DOMRect {
  return { left: 0, top: 0, right: width, bottom: 24, width, height: 24, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

const OUT = () => [{ key: "out", label: "确认出库" }];
const RED = () => [{ key: "red", label: "生成红字出库单" }];

let view: MountedView | null = null;
let mockRowActionsWidth = 0;

beforeEach(() => {
  mockRowActionsWidth = 0;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "table-root" ? 960 : 0;
    },
  });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute("data-part") === "row-actions") return makeRect(mockRowActionsWidth);
    return makeRect(0);
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

function colWidths(testId: string): number[] {
  const root = view!.host.querySelector(`[data-test-id='${testId}']`) as HTMLElement;
  const table = root.querySelector("table") as HTMLTableElement;
  return Array.from(table.querySelectorAll("colgroup col"), (col) => Number.parseFloat((col as HTMLElement).style.width) || 0);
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

describe("actionsFitWidth — 纯计算规则", () => {
  it("未测出或小于下限时保留档位 / 宿主下限与表头所需", () => {
    expect(actionsFitWidth(COLUMN_WIDTH.actions.oneMenu, 48, undefined, undefined)).toBe(120);
    expect(actionsFitWidth(COLUMN_WIDTH.actions.two, 48, undefined, 90)).toBe(168);
    expect(actionsFitWidth(80, 96, undefined, 70)).toBe(96);
  });

  it("实测更宽时自动扩宽，宿主数字 width 只是下限；给了 maxWidth 才封顶", () => {
    expect(actionsFitWidth(80, 48, undefined, 215.2)).toBe(216);
    expect(actionsFitWidth(120, 48, undefined, 360)).toBe(360);
    expect(actionsFitWidth(80, 48, 160, 240)).toBe(160);
    expect(actionsFitWidth(80, 48, 160, 110)).toBe(110);
  });
});

describe("actionsColumn — nowrap 与实测列宽", () => {
  it("row-actions 包装带 inline-flex flex-nowrap（只靠类名，table.css 不再有全局 row-actions 规则）且保留 fixed: right", async () => {
    // 全局 `.eui-table [data-part="row-actions"]` 会波及 EditableTable 的行动作条（它也用 row-actions），类名已足够
    const css = readFileSync(join(__dirname, "table.css"), "utf8");
    expect(css).not.toMatch(/\.eui-table \[data-part="row-actions"\]\s*\{/);

    const col = actionsColumn<Row>({ title: "操作" }, { items: OUT, width: "one" });
    expect(col.fixed).toBe("right");
    expect(col.kind).toBe("actions");
    expect(col.width).toBe(COLUMN_WIDTH.actions.one);

    mockRowActionsWidth = 180;
    const rows: Row[] = [{ id: "1", name: "示例客户", actionText: "确认出库" }];
    view = await mount(
      <ClientTable<Row>
        testId="act-nowrap"
        rowKey="id"
        columns={[{ title: "客户", dataIndex: "name", key: "name" }, col]}
        rows={rows}
        labels={LABELS}
        pagination={false}
        mobile="table"
      />,
    );

    const wrapper = view.host.querySelector<HTMLElement>("[data-part='row-actions']")!;
    expect(wrapper.className).toContain("inline-flex");
    expect(wrapper.className).toContain("flex-nowrap");
    expect(wrapper.className).toContain("whitespace-nowrap");
    expect(wrapper.closest("td")?.getAttribute("data-cell")).toBe("actions");

    // 非权重表：操作列实测扩宽到 ≥ 180，同时不把整表强切为 tableLayout="fixed"
    const widths = colWidths("act-nowrap");
    expect(widths[1]).toBeGreaterThanOrEqual(180);
    expect(view.host.querySelector("table")?.style.tableLayout).not.toBe("fixed");
  });

  it("宿主硬写 width: 80 作为下限不封顶；显式 maxWidth: 140 时封顶", async () => {
    mockRowActionsWidth = 220;
    const rows: Row[] = [{ id: "1", name: "客户 A", actionText: "生成红字出库单" }];
    const baseCols: MobileColumn<Row>[] = [{ title: "客户", dataIndex: "name", key: "name" }];

    // 不设 maxWidth：width 80 仅是下限，扩宽到 ≥ 220
    view = await mount(
      <ClientTable<Row>
        testId="floor-table"
        rowKey="id"
        columns={[
          ...baseCols,
          actionsColumn<Row>(
            { title: "操作" },
            { items: RED, width: 80 },
          ),
        ]}
        rows={rows}
        labels={LABELS}
        pagination={false}
        mobile="table"
      />,
    );
    expect(colWidths("floor-table")[1]).toBeGreaterThanOrEqual(220);

    // 显式 maxWidth: 140：封顶在 140
    await view.rerender(
      <ClientTable<Row>
        testId="floor-table"
        rowKey="id"
        columns={[
          ...baseCols,
          actionsColumn<Row>(
            { title: "操作" },
            { items: RED, width: 80, maxWidth: 140 },
          ),
        ]}
        rows={rows}
        labels={LABELS}
        pagination={false}
        mobile="table"
      />,
    );
    expect(colWidths("floor-table")[1]).toBe(140);
  });
});

describe("actionsColumn — DataTable 集成与手机卡片", () => {
  it("DataTable actions 属性支持实测与 maxWidth，且与 fit 数据列协同", async () => {
    mockRowActionsWidth = 196;
    const page: Page<Row> = { items: [{ id: "1", name: "华东精工", actionText: "审核" }], page: 1, pageSize: 20, total: 1 };
    const query = stubQuery();

    view = await mount(
      <DataTable<Row>
        testId="dt-actions"
        rowKey="id"
        columns={[withEllipsis<Row>({ title: "客户", dataIndex: "name", key: "name" }, { fit: { max: 220 } })]}
        actions={{
          title: "操作",
          width: 90,
          items: () => [
            { key: "out", label: "确认出库" },
            { key: "lot", label: "补选批号" },
          ],
        }}
        page={page}
        query={query}
        labels={LABELS}
        mobile="table"
      />,
    );

    const widths = colWidths("dt-actions");
    expect(widths[1]).toBeGreaterThanOrEqual(196);
  });

  it("手机卡片模式下保留卡片底部动作行并允许换行避免窄屏截断", async () => {
    const rows: Row[] = [{ id: "1", name: "示例客户", actionText: "确认出库" }];
    view = await mount(
      <CompactLayoutProvider compact>
        <ClientTable<Row>
          testId="card-actions"
          rowKey="id"
          columns={[
            { title: "客户", dataIndex: "name", key: "name" },
            actionsColumn<Row>({ title: "操作" }, { items: OUT }),
          ]}
          rows={rows}
          labels={LABELS}
          pagination={false}
        />
      </CompactLayoutProvider>,
    );

    const card = view.host.querySelector("[data-test-id='card-actions-cards-card']");
    expect(card).not.toBeNull();
    const rowActions = card!.querySelector("[data-part='row-actions']");
    expect(rowActions).not.toBeNull();
    expect(rowActions!.parentElement?.className).toContain("flex-wrap");
  });
});

/** 用户列宽 / 拖动 / 壳子表格共用的两列(客户 + 操作列下限 80)。 */
const columns = (): MobileColumn<Row>[] => [
  { title: "客户", dataIndex: "name", key: "name" },
  actionsColumn<Row>({ title: "操作" }, { items: RED, width: 80 }),
];
const rows: Row[] = [{ id: "1", name: "示例客户", actionText: "生成红字出库单" }];

describe("actionsColumn — 用户列宽与拖动中照样实测", () => {
  it("有用户列宽（定宽布局）：操作列按实测（不用存下的操作列宽），scroll.x 按实测后的列宽求和", async () => {
    mockRowActionsWidth = 210;
    view = await mount(
      <ClientTable<Row>
        testId="stored"
        rowKey="id"
        columns={columns()}
        rows={rows}
        labels={LABELS}
        pagination={false}
        mobile="table"
        columnState={{ order: [], hidden: [], widths: { name: 200, actions: 96 } }}
        onColumnStateChange={() => undefined}
      />,
    );
    const widths = colWidths("stored");
    expect(widths[0]).toBe(200);
    expect(widths[1]).toBeGreaterThanOrEqual(210);
    const table = view.host.querySelector<HTMLTableElement>("[data-test-id='stored'] table")!;
    expect(table.style.tableLayout).toBe("fixed");
    expect(Number.parseFloat(table.style.width)).toBe(widths[0]! + widths[1]!);

    // 存下的操作列宽（拖别的列时顺手记下的屏幕宽）不沿用：仍按实测，按钮变短时列也收窄
    mockRowActionsWidth = 150;
    await view.rerender(
      <ClientTable<Row>
        testId="stored"
        rowKey="id"
        columns={columns()}
        rows={rows}
        labels={LABELS}
        pagination={false}
        mobile="table"
        columnState={{ order: [], hidden: [], widths: { name: 200, actions: 260 } }}
        onColumnStateChange={() => undefined}
      />,
    );
    expect(colWidths("stored")[1]).toBeGreaterThanOrEqual(150);
    expect(colWidths("stored")[1]).toBeLessThan(260);
  });

  it("拖动中（draft 基线）：操作列不用基线里量到的宽，回到下限后按实测定宽（按钮变短时也收窄）", () => {
    const byKey = (list: readonly MobileColumn<Row>[], key: string) => list.find((column) => column.key === key)!;
    const applied = applyColumnState(columns(), { order: [], hidden: [], widths: {} }, { id: "name", width: 240, baseline: { name: 180, actions: 300 } }) as MobileColumn<Row>[];
    expect(byKey(applied, "name").width).toBe(240);
    expect(byKey(applied, "actions").width).toBeLessThan(300);
    const fitted = listActionsFittedColumns(applied, { actions: 214 }) as MobileColumn<Row>[];
    expect(byKey(fitted, "actions").width).toBe(214);
    // 宿主给操作列开了 resizable：用户列宽照常作下限
    const resizable = columns().map((column) => (column.key === "actions" ? { ...column, resizable: true } : column));
    const own = applyColumnState(resizable, { order: [], hidden: [], widths: { actions: 260 } }) as MobileColumn<Row>[];
    expect(byKey(listActionsFittedColumns(own, { actions: 214 }) as MobileColumn<Row>[], "actions").width).toBe(260);
  });

  it("挂载的表格里拖别的列：基线记下的操作列宽不锁死操作列，之后按实测定宽", async () => {
    mockRowActionsWidth = 205;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.getAttribute("data-part") === "row-actions") return makeRect(mockRowActionsWidth);
      return makeRect(this.tagName === "TH" ? 150 : 0);
    });
    const resizableCols = (): MobileColumn<Row>[] => [{ title: "客户", dataIndex: "name", key: "name", width: 160, resizable: true }, columns()[1]!];
    let saved: ColumnState | null = null;
    const table = (state?: ColumnState) => (
      <ClientTable<Row>
        testId="drag"
        rowKey="id"
        columns={resizableCols()}
        rows={rows}
        labels={LABELS}
        pagination={false}
        mobile="table"
        columnState={state}
        onColumnStateChange={(next) => {
          saved = next;
        }}
      />
    );
    view = await mount(table());
    const handle = view.host.querySelector<HTMLElement>("[data-test-id='drag-col-resize-name']")!;
    expect(handle).not.toBeNull();
    const pointer = async (type: string, clientX: number) =>
      act(async () => {
        handle.dispatchEvent(new PointerEvent(type, { button: 0, clientX, pointerId: 1, bubbles: true }));
      });
    await pointer("pointerdown", 100);
    await pointer("pointermove", 140);
    await act(async () => {
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    });
    // 拖动中操作列不缩成基线
    expect(colWidths("drag")[1]).toBeGreaterThanOrEqual(205);
    await pointer("pointerup", 140);
    expect(saved).not.toBeNull();
    // 第一次拖动顺手记下了操作列的屏幕宽(150)
    expect(saved!.widths.actions).toBe(150);
    await view.rerender(table(saved!));
    expect(colWidths("drag")[1]).toBeGreaterThanOrEqual(205);
    // 按钮变短：操作列跟着收窄，不停在第一次拖动时记下的宽
    mockRowActionsWidth = 120;
    await view.rerender(table({ ...saved!, widths: { ...saved!.widths } }));
    expect(colWidths("drag")[1]).toBeLessThan(205);
  });

});

describe("actionsColumn — 不带 fit 接线的表格（DensityTable / DataTableShell）照样实测", () => {
  it("DensityTable 接了列状态（存下的列宽）：操作列只实测一次并按实测定宽", async () => {
    mockRowActionsWidth = 212;
    view = await mount(
      <DensityTable<Row>
        testId="density-state"
        rowKey="id"
        columns={columns()}
        dataSource={rows}
        pagination={false}
        columnState={{ order: [], hidden: [], widths: { name: 170, actions: 90 } }}
        onColumnStateChange={() => undefined}
      />,
    );
    const widths = colWidths("density-state");
    expect(widths[0]).toBe(170);
    expect(widths[1]).toBeGreaterThanOrEqual(212);
    // 只有一处挂测量标记(最终交给 antd 的列)
    const marked = view.host.querySelectorAll("[data-test-id='density-state'] tbody td[data-fit-col]");
    expect(marked.length).toBe(1);
  });

  it("DataTableShell（不支持数据列 fit）与 DensityTable（未接列状态，列原样交给 antd）：操作列照样实测扩宽", async () => {
    mockRowActionsWidth = 205;
    view = await mount(
      <>
        <DataTableShell<Row> testId="shell" rowKey="id" columns={columns()} dataSource={rows} />
        <DensityTable<Row> testId="density" rowKey="id" columns={columns()} dataSource={rows} />
      </>,
    );
    expect(colWidths("shell")[1]).toBeGreaterThanOrEqual(205);
    expect(colWidths("density")[1]).toBeGreaterThanOrEqual(205);
  });

  it("DataTableShell 有用户列宽时操作列仍实测", async () => {
    mockRowActionsWidth = 230;
    view = await mount(
      <DataTableShell<Row>
        testId="shell-stored"
        rowKey="id"
        columns={columns()}
        dataSource={rows}
        columnState={{ order: [], hidden: [], widths: { name: 180, actions: 100 } }}
        onColumnStateChange={() => undefined}
      />,
    );
    const widths = colWidths("shell-stored");
    expect(widths[0]).toBe(180);
    expect(widths[1]).toBeGreaterThanOrEqual(230);
  });
});

