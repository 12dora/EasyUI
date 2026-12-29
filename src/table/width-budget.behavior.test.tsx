// @vitest-environment happy-dom
/**
 * User risk: a list whose fixed column widths add up to more than its card
 * scrolls horizontally, and the fixed-right actions column quietly covers the
 * last data column (e.g. 1116px of columns in a < 1000px card). The table
 * must say so once in development, hand the overflow to `onOverflow` when the
 * host asks (production too), stay silent when switched off, and never break
 * where ResizeObserver does not exist.
 */
import type { ColumnsType } from "antd/es/table";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { ClientTable } from "./client-table";
import { DataTable, type DataTableLabels } from "./data-table";
import { DataTableShell } from "./data-table-shell";
import { TableColumnDefaultsProvider } from "./table-column-defaults";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";
import { tableScrollOf } from "./table-scroll";
import type { WidthBudget, WidthBudgetOverflow } from "./width-budget";
import { TableWidthBudgetProvider } from "./width-budget-provider";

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

const LABELS: DataTableLabels = {
  search: "Search",
  reset: "Reset",
  filter: "Filter",
  sortAsc: "Ascending",
  sortDesc: "Descending",
  empty: "Nothing here yet",
  pageSize: "/ page",
};

interface Row {
  id: string;
  name: string;
}

const ROWS: Row[] = [{ id: "a", name: "Registry" }];

/** A wide customer table: 1084px of columns, + 32px selection = 1116px. */
const CUSTOMER_COLUMNS: ColumnsType<Row> = [
  { key: "name", dataIndex: "name", width: 200 },
  { key: "owner", width: 80 },
  { key: "business", width: 104 },
  { key: "term", width: 72 },
  { key: "credit", width: 80 },
  { key: "receivable", width: 120 },
  { key: "balance", width: 120 },
  { key: "date", width: 104 },
  { key: "status", width: 72 },
  { key: "actions", width: 132, fixed: "right" },
];

let view: MountedView | null = null;
let warnSpy: { mock: { calls: unknown[][] } } = { mock: { calls: [] } };

beforeEach(() => {
  FakeResizeObserver.instances = [];
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  warnSpy = vi.spyOn(globalThis.console, "warn").mockImplementation(() => undefined);
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function root(testId: string): HTMLElement {
  const element = view!.host.querySelector<HTMLElement>(`[data-test-id='${testId}'].eui-table`);
  if (!element) throw new Error(`missing table root ${testId}`);
  return element;
}

function observersOf(element: Element): FakeResizeObserver[] {
  return FakeResizeObserver.instances.filter((observer) => !observer.disconnected && observer.targets.includes(element));
}

/** Give the table root a width and fire its observer(s) (useElementSize reads the entry's content box), like a real layout pass. */
async function resize(testId: string, width: number): Promise<void> {
  const element = root(testId);
  Object.defineProperty(element, "clientWidth", { configurable: true, value: width });
  for (const observer of observersOf(element)) {
    const entry = { target: element, contentRect: { width, height: 0 } } as unknown as ResizeObserverEntry;
    await act(async () => observer.callback([entry], observer as unknown as ResizeObserver));
  }
}

function budgetWarnings(): unknown[][] {
  return warnSpy.mock.calls.filter((call) => String(call[0]).startsWith("[easy-ui] 表格"));
}

async function renderClient(budget?: WidthBudget | false, wrap?: (node: ReactNode) => ReactNode) {
  const table = (
    <ClientTable<Row>
      testId="customers-table"
      rowKey="id"
      labels={LABELS}
      rows={ROWS}
      columns={CUSTOMER_COLUMNS}
      rowSelection={{}}
      widthBudget={budget}
    />
  );
  const node = wrap ? wrap(table) : table;
  if (view) await view.rerender(node);
  else view = await mount(node);
}

describe("ClientTable width budget", () => {
  it("warns once when fixed widths overflow the table root and lists offending columns", async () => {
    await renderClient();
    await resize("customers-table", 900);
    await resize("customers-table", 900);
    await resize("customers-table", 880);
    const warnings = budgetWarnings();
    expect(warnings).toHaveLength(1);
    expect(String(warnings[0]?.[0])).toContain("表格 customers-table 固定列宽合计 1116px,超出容器 900px:selection 32 · name 200");
    expect(String(warnings[0]?.[0])).toContain("(超出列:date 104 · status 72 · actions 132)");
  });

  it("switches scroll.x to the full column width sum (including fixed actions) and marks overflow affordance when overflowing", async () => {
    await renderClient();
    const element = root("customers-table");
    expect(element.classList.contains("eui-table-overflow-x")).toBe(false);
    expect(element.getAttribute("data-overflow-x")).toBeNull();
    expect(element.querySelector<HTMLElement>("table")?.style.width).toBe("max-content");

    await resize("customers-table", 1000);
    expect(element.classList.contains("eui-table-overflow-x")).toBe(true);
    expect(element.getAttribute("data-overflow-x")).toBe("true");
    expect(element.querySelector<HTMLElement>("table")?.style.width).toBe("1116px");

    await resize("customers-table", 1200);
    expect(element.classList.contains("eui-table-overflow-x")).toBe(false);
    expect(element.getAttribute("data-overflow-x")).toBeNull();
    expect(element.querySelector<HTMLElement>("table")?.style.width).toBe("max-content");
  });

  it("stays silent when the columns fit", async () => {
    await renderClient();
    await resize("customers-table", 1200);
    expect(budgetWarnings()).toHaveLength(0);
  });

  it("counts extra width from the prop", async () => {
    await renderClient({ extra: 100 });
    await resize("customers-table", 1200);
    expect(String(budgetWarnings()[0]?.[0])).toContain("合计 1216px");
  });

  it("reports to onOverflow only when the table goes from fitting to overflowing", async () => {
    const seen: WidthBudgetOverflow[] = [];
    await renderClient({ onOverflow: (info) => seen.push(info) });
    await resize("customers-table", 1000);
    await resize("customers-table", 990);
    await resize("customers-table", 960);
    expect(seen.map((info) => [info.sum, info.container])).toEqual([[1116, 1000]]);
    expect(seen[0]?.testId).toBe("customers-table");
    expect(seen[0]?.fixed).toBe(true);
    expect(seen[0]?.widths[0]).toEqual({ key: "selection", width: 32 });
    await resize("customers-table", 1200);
    await resize("customers-table", 1000);
    expect(seen).toHaveLength(2);
    expect(budgetWarnings()).toHaveLength(1);
  });
});

/**
 * 回归场景(首列钉左、其余列没有数字宽度,容器宽 720px):挂了 `TableColumnDefaultsProvider` 后表头多了拖柄槽,
 * 列宽下限之和超出容器 → 切数字 `scroll.x`;rc-table 对「钉住的列 + 数字 `scroll.x`」缺省用定宽布局,把 `scroll.x` 平分给各列,
 * 长表头的列被压得比标题还窄(表头截断、姓名格溢出)。溢出时必须保持自动布局:列宽按内容 / 表头撑开,`scroll.x` 只当最小宽度。
 */
const OVERVIEW_COLUMNS: ColumnsType<Row> = [
  { key: "name", dataIndex: "name", title: "姓名", fixed: "left" },
  { key: "team", title: "销售组" },
  { key: "logs", title: "本周日志" },
  { key: "weekly", title: "上周周总结" },
  { key: "absent", title: "本月出勤异常" },
  { key: "trips", title: "本月公出" },
  { key: "claims", title: "待处理报销" },
  { key: "deduction", title: "11月考核扣款" },
  { key: "target", title: "本月目标完成" },
];

describe("overflowing pinned table without column widths", () => {
  it("keeps auto layout so width-less columns are not split evenly below their headers (with and without the provider)", async () => {
    for (const resizable of [true, false]) {
      const node = (
        <TableColumnDefaultsProvider resizable={resizable}>
          <ClientTable<Row> testId="overview" rowKey="id" labels={LABELS} rows={ROWS} columns={OVERVIEW_COLUMNS} pagination={false} mobile="table" />
        </TableColumnDefaultsProvider>
      );
      if (view) await view.rerender(node);
      else view = await mount(node);
      await resize("overview", 600);
      const element = root("overview");
      expect(element.classList.contains("eui-table-overflow-x")).toBe(true);
      const tableElement = element.querySelector<HTMLElement>("table");
      expect(tableElement?.style.width).toMatch(/^\d+px$/);
      expect(tableElement?.style.tableLayout).toBe("auto");
      // 拖柄照常在(Provider 打开时)。
      expect(element.querySelectorAll("[data-part='col-resize']").length > 0).toBe(resizable);
    }
  });

  it("tableScrollOf: overflow without user / declared widths asks for auto layout; user widths still switch to fixed", () => {
    const columns = [{ key: "a", minWidth: 120, fixed: "left" as const }, { key: "b", minWidth: 200 }];
    expect(tableScrollOf({ scroll: undefined, columns, selection: 0, sized: false, overflow: true })).toEqual({ scroll: { x: 320 }, tableLayout: "auto" });
    expect(tableScrollOf({ scroll: undefined, columns, selection: 0, sized: false })).toEqual({ scroll: { x: "max-content" }, tableLayout: undefined });
    expect(tableScrollOf({ scroll: undefined, columns: [{ key: "a", width: 120 }], selection: 0, sized: true, overflow: true }).tableLayout).toBe("fixed");
  });
});

describe("ClientTable width budget: non-fixed parity, off mode, and environment", () => {
  it("does not warn or trigger fixed-column overflow protection for an intentionally scrolling report without fixed columns", async () => {
    const onOverflow = vi.fn();
    view = await mount(
      <ClientTable<Row>
        testId="wide-report"
        rowKey="id"
        labels={LABELS}
        rows={ROWS}
        columns={CUSTOMER_COLUMNS.map((column) => ({ ...column, fixed: undefined }))}
        widthBudget={{ onOverflow }}
      />,
    );
    await resize("wide-report", 800);
    expect(budgetWarnings()).toHaveLength(0);
    expect(onOverflow).toHaveBeenCalledTimes(1);
    expect(onOverflow.mock.calls[0]?.[0]).toMatchObject({ fixed: false, sum: 1084 });
    // Non-fixed tables keep max-content and no overflow class in dev just like in prod
    expect(root("wide-report").classList.contains("eui-table-overflow-x")).toBe(false);
    expect(root("wide-report").getAttribute("data-overflow-x")).toBeNull();
    expect(root("wide-report").querySelector<HTMLElement>("table")?.style.width).toBe("max-content");
  });

  it("does not observe a table without fixed columns or onOverflow in either dev or prod (dev/prod parity)", async () => {
    view = await mount(
      <ClientTable<Row>
        testId="plain-dev"
        rowKey="id"
        labels={LABELS}
        rows={ROWS}
        columns={CUSTOMER_COLUMNS.map((column) => ({ ...column, fixed: undefined }))}
      />,
    );
    expect(observersOf(root("plain-dev"))).toHaveLength(0);
    expect(root("plain-dev").classList.contains("eui-table-overflow-x")).toBe(false);
    expect(root("plain-dev").querySelector<HTMLElement>("table")?.style.width).toBe("max-content");
  });

  it("suppresses console.warn and onOverflow when switched off, while keeping fixed-column overflow protection active", async () => {
    const onOverflow = vi.fn();
    await renderClient(false);
    expect(observersOf(root("customers-table"))).toHaveLength(1);
    await resize("customers-table", 900);
    expect(budgetWarnings()).toHaveLength(0);
    expect(root("customers-table").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(root("customers-table").querySelector<HTMLElement>("table")?.style.width).toBe("1116px");

    await renderClient({ mode: "off", onOverflow });
    await resize("customers-table", 880);
    expect(budgetWarnings()).toHaveLength(0);
    expect(onOverflow).not.toHaveBeenCalled();
    expect(root("customers-table").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(root("customers-table").querySelector<HTMLElement>("table")?.style.width).toBe("1116px");

    await view?.unmount();
    view = null;
    view = await mount(
      <ClientTable<Row>
        testId="off-no-fixed"
        rowKey="id"
        labels={LABELS}
        rows={ROWS}
        columns={CUSTOMER_COLUMNS.map((column) => ({ ...column, fixed: undefined }))}
        widthBudget={{ mode: "off", onOverflow }}
      />,
    );
    expect(observersOf(root("off-no-fixed"))).toHaveLength(0);
  });

  it("is silent in production but still reports to onOverflow", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const onOverflow = vi.fn();
    await renderClient({ onOverflow });
    await resize("customers-table", 1000);
    expect(onOverflow).toHaveBeenCalledTimes(1);
    expect(budgetWarnings()).toHaveLength(0);
  });

  it("does not observe in production without fixed columns or onOverflow, but still guards fixed columns in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    view = await mount(
      <ClientTable<Row>
        testId="plain-report"
        rowKey="id"
        labels={LABELS}
        rows={ROWS}
        columns={CUSTOMER_COLUMNS.map((column) => ({ ...column, fixed: undefined }))}
      />,
    );
    expect(observersOf(root("plain-report"))).toHaveLength(0);
    await view.unmount();
    view = null;
    await renderClient();
    await resize("customers-table", 1000);
    expect(root("customers-table").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(root("customers-table").querySelector<HTMLElement>("table")?.style.width).toBe("1116px");
    expect(budgetWarnings()).toHaveLength(0);
  });

  it("renders without ResizeObserver", async () => {
    vi.unstubAllGlobals();
    vi.stubGlobal("ResizeObserver", undefined);
    await renderClient();
    expect(root("customers-table")).toBeTruthy();
    expect(budgetWarnings()).toHaveLength(0);
  });
});

describe("TableWidthBudgetProvider", () => {
  it("supplies an app-wide onOverflow", async () => {
    const onOverflow = vi.fn();
    await renderClient(undefined, (node) => <TableWidthBudgetProvider value={{ onOverflow }}>{node}</TableWidthBudgetProvider>);
    await resize("customers-table", 1000);
    expect(onOverflow).toHaveBeenCalledTimes(1);
  });

  it("can switch warnings off for a whole area while keeping fixed-column protection, and the prop wins", async () => {
    await renderClient(undefined, (node) => <TableWidthBudgetProvider value={false}>{node}</TableWidthBudgetProvider>);
    expect(observersOf(root("customers-table"))).toHaveLength(1);
    await resize("customers-table", 1000);
    expect(budgetWarnings()).toHaveLength(0);
    expect(root("customers-table").classList.contains("eui-table-overflow-x")).toBe(true);
    expect(root("customers-table").querySelector<HTMLElement>("table")?.style.width).toBe("1116px");
    await renderClient({ mode: "warn" }, (node) => <TableWidthBudgetProvider value={false}>{node}</TableWidthBudgetProvider>);
    await resize("customers-table", 1000);
    expect(budgetWarnings()).toHaveLength(1);
  });
});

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

describe("DataTable and DataTableShell", () => {
  it("DataTable counts its generated actions column", async () => {
    view = await mount(
      <DataTable<Row>
        testId="orders"
        rowKey="id"
        columns={[{ key: "name", dataIndex: "name", width: 600 }]}
        page={{ items: ROWS, page: 1, pageSize: 20, total: 1 }}
        query={stubQuery()}
        labels={LABELS}
        actions={{ title: "Actions", width: 500, items: () => [] }}
      />,
    );
    await resize("orders", 1000);
    expect(String(budgetWarnings()[0]?.[0])).toContain("表格 orders 固定列宽合计 1100px,超出容器 1000px:name 600 · actions 500");
  });

  it("DataTableShell uses its data-test-id", async () => {
    view = await mount(
      <DataTableShell<Row> testId="shell" rowKey="id" dataSource={ROWS} columns={[{ key: "name", dataIndex: "name", width: 1200, fixed: "left" }]} />,
    );
    await resize("shell", 1000);
    expect(String(budgetWarnings()[0]?.[0])).toContain("表格 shell 固定列宽合计 1200px");
  });
});
