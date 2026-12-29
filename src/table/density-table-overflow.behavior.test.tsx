// @vitest-environment happy-dom
/**
 * User risk: `DensityTable` 在半幅栏 / 滑窗里,数据列 + 右固定操作列(实测宽)合计超出容器时,`scroll.x: "max-content"`
 * 让 rc-table 把钉住的操作列盖在最后一列数据上(如 5 列 520px + 操作列时,末列被盖掉一半)。
 * 钉住:放得下不出滚动;放不下切数字 `scroll.x`(含操作列)+ `.eui-table-overflow-x`,与 DataTable / ClientTable 同一机制;
 * 没有固定列的表不观察、不改 `scroll`;宿主给的 `scroll.y` 等字段保留。
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { actionsColumn } from "./column-preset-actions";
import { DensityTable } from "./density-table";
import type { MobileColumn } from "./table-columns";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  readonly targets: Element[] = [];
  disconnected = false;
  constructor(readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(target: Element): void {
    this.targets.push(target);
  }
  unobserve(): void {}
  disconnect(): void {
    this.disconnected = true;
  }
}

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [{ id: "1", name: "示例客户" }];
const DATA_WIDTHS = [160, 100, 100, 100, 60] as const;
const DATA_SUM = DATA_WIDTHS.reduce((total, width) => total + width, 0);
const ACTIONS_WIDTH = 212;
const ITEMS = () => [{ key: "invoice", label: "登记开票" }];

const DATA_COLUMNS: MobileColumn<Row>[] = DATA_WIDTHS.map((width, index) => ({ title: `列${index}`, dataIndex: "name", key: `c${index}`, width }));
const WITH_ACTIONS: MobileColumn<Row>[] = [...DATA_COLUMNS, actionsColumn<Row>({ title: "操作" }, { items: ITEMS, width: 80 })];

let view: MountedView | null = null;

beforeEach(() => {
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(globalThis.console, "warn").mockImplementation(() => undefined);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const width = this.getAttribute("data-part") === "row-actions" ? ACTIONS_WIDTH : 0;
    return { left: 0, top: 0, right: width, bottom: 24, width, height: 24, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function root(testId: string): HTMLElement {
  const element = view!.host.querySelector<HTMLElement>(`[data-test-id='${testId}'].eui-table`);
  if (!element) throw new Error(`missing table root ${testId}`);
  return element;
}

const tableOf = (testId: string): HTMLElement | null => root(testId).querySelector<HTMLElement>("table");

async function resize(testId: string, width: number): Promise<void> {
  const element = root(testId);
  for (const observer of FakeResizeObserver.instances.filter((item) => !item.disconnected && item.targets.includes(element))) {
    const entry = { target: element, contentRect: { width, height: 0 } } as unknown as ResizeObserverEntry;
    await act(async () => observer.callback([entry], observer as unknown as ResizeObserver));
  }
}

async function renderTable(columns: MobileColumn<Row>[], extra: { scroll?: { x?: number | string; y?: number } } = {}): Promise<void> {
  view = await mount(<DensityTable<Row> testId="pending" rowKey="id" columns={columns} dataSource={ROWS} pagination={false} {...extra} />);
}

describe("DensityTable · 右固定操作列不盖住末列数据", () => {
  it("列宽 + 实测操作列放得下:不出滚动(max-content、无溢出类);放不下:scroll.x = 列宽总和并加溢出类;再放宽恢复", async () => {
    await renderTable(WITH_ACTIONS);
    const element = root("pending");
    expect(element.classList.contains("eui-table-overflow-x")).toBe(false);
    expect(element.getAttribute("data-overflow-x")).toBeNull();
    expect(tableOf("pending")?.style.width).toBe("max-content");

    // 数据列 520px + 操作列 ≥ 212px:700px 的容器放不下
    expect(DATA_SUM).toBe(520);
    await resize("pending", 700);
    expect(element.classList.contains("eui-table-overflow-x")).toBe(true);
    expect(element.getAttribute("data-overflow-x")).toBe("true");
    const width = Number.parseFloat(tableOf("pending")?.style.width ?? "");
    // 含实测操作列的总宽:不小于 数据列 + 实测宽,不是 max-content
    expect(width).toBeGreaterThanOrEqual(DATA_SUM + ACTIONS_WIDTH);
    expect(tableOf("pending")?.style.tableLayout).not.toBe("fixed");

    await resize("pending", 1200);
    expect(element.classList.contains("eui-table-overflow-x")).toBe(false);
    expect(element.getAttribute("data-overflow-x")).toBeNull();
    expect(tableOf("pending")?.style.width).toBe("max-content");
  });

  it("宿主的 scroll.y 在溢出时保留,x 换成数字", async () => {
    await renderTable(WITH_ACTIONS, { scroll: { x: "max-content", y: 240 } });
    await resize("pending", 700);
    expect(root("pending").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(Number.parseFloat(tableOf("pending")?.style.width ?? "")).toBeGreaterThanOrEqual(DATA_SUM + ACTIONS_WIDTH);
    expect(root("pending").querySelector<HTMLElement>(".ant-table-body")?.style.maxHeight).toBe("240px");
  });

  it("接了列状态(给了 columnState)的表同样防遮挡", async () => {
    view = await mount(
      <DensityTable<Row>
        testId="pending"
        rowKey="id"
        columns={WITH_ACTIONS}
        dataSource={ROWS}
        pagination={false}
        columnState={{ order: [], hidden: [], widths: {} }}
        onColumnStateChange={() => undefined}
      />,
    );
    await resize("pending", 700);
    expect(root("pending").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(Number.parseFloat(tableOf("pending")?.style.width ?? "")).toBeGreaterThanOrEqual(DATA_SUM + ACTIONS_WIDTH);
    await resize("pending", 1200);
    expect(root("pending").classList.contains("eui-table-overflow-x")).toBe(false);
  });

  it("只有左固定列的矩阵表:不触发防遮挡(不观察、max-content、无溢出类),与以前一样横向滚动", async () => {
    const left: MobileColumn<Row>[] = DATA_COLUMNS.map((column, index) => (index === 0 ? { ...column, fixed: "left" as const } : column));
    await renderTable(left);
    expect(FakeResizeObserver.instances.filter((item) => !item.disconnected && item.targets.includes(root("pending")))).toHaveLength(0);
    await resize("pending", 300);
    expect(root("pending").classList.contains("eui-table-overflow-x")).toBe(false);
    expect(root("pending").getAttribute("data-overflow-x")).toBeNull();
    expect(tableOf("pending")?.style.width).toBe("max-content");
  });

  it("widthBudget={false}:不再提示超出,防遮挡照常生效", async () => {
    const warn = vi.spyOn(globalThis.console, "warn");
    view = await mount(<DensityTable<Row> testId="pending" rowKey="id" columns={WITH_ACTIONS} dataSource={ROWS} pagination={false} widthBudget={false} />);
    await resize("pending", 700);
    expect(root("pending").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(warn.mock.calls.filter((call) => String(call[0]).startsWith("[easy-ui] 表格"))).toHaveLength(0);
  });

  it("没有固定列的宽表:不观察容器、不改 scroll(横向滚动照旧 max-content)", async () => {
    await renderTable(DATA_COLUMNS);
    expect(FakeResizeObserver.instances.filter((item) => !item.disconnected && item.targets.includes(root("pending")))).toHaveLength(0);
    expect(root("pending").classList.contains("eui-table-overflow-x")).toBe(false);
    expect(tableOf("pending")?.style.width).toBe("max-content");
  });
});
