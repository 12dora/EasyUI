// @vitest-environment happy-dom
/**
 * 用户风险:antd 虚拟表要求数字 `scroll.x` / `scroll.y`,而 EasyUI 表格缺省 `scroll.x = "max-content"` ——
 * 直接透传 `virtual` 时列宽塌成 1px、表体固定 500px。这里钉住:`virtual` 属性算出列宽之和与表体高度、
 * 一万行只渲染可见的几行、填满父容器按测量收敛、与 `sortable` 同用开发期抛错、手机卡片不受影响。
 */
import type { ColumnsType } from "antd/es/table";
import { afterEach, describe, expect, it, vi } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { ClientTable } from "./client-table";
import { DataTable } from "./data-table";
import { DataTableShell } from "./data-table-shell";
import { ROW_EXIT_CLASS } from "./row-motion";
import { parseTableQuery, tableListParams, type TableQuery } from "./table-query";
import type { MobileColumn } from "./table-columns";
import { tableScrollOf, virtualWidthSum } from "./table-scroll";
import { assertVirtualCombination, VIRTUAL_FALLBACK_HEIGHT } from "./table-virtual";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Row {
  id: string;
  name: string;
  amount: number;
}

const ROWS: Row[] = Array.from({ length: 10_000 }, (_, index) => ({ id: `r${index}`, name: `客户 ${index}`, amount: index }));

const COLUMNS: ColumnsType<Row> = [
  { title: "客户", dataIndex: "name", key: "name", width: 200 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 120 },
];

let view: MountedView | null = null;

afterEach(async () => {
  await view?.unmount();
  view = null;
});

function holder(): HTMLElement | null {
  return view!.host.querySelector<HTMLElement>(".ant-table-tbody-virtual-holder");
}

describe("virtualWidthSum / tableScrollOf", () => {
  it("数字宽度照计,没有宽度的列按下限(列宽预设 → 64),hidden 不计,列组下钻,加勾选列", () => {
    const columns: MobileColumn<Row>[] = [
      { key: "a", width: 100 },
      { key: "b" },
      { key: "c", minWidth: 90 },
      { key: "d", width: 50, hidden: true },
      { key: "g", children: [{ key: "g1", width: 30 }, { key: "g2", width: 40 }] } as MobileColumn<Row>,
    ];
    expect(virtualWidthSum(columns, 32)).toBe(32 + 100 + 64 + 90 + 30 + 40);
    // responsive 列与列宽预算同口径不计(合计是下限)。
    expect(virtualWidthSum([{ key: "a", width: 100 }, { key: "r", width: 80, responsive: ["md"] }] as MobileColumn<Row>[])).toBe(100);
  });

  it("虚拟模式没有 columns(JSX 子元素写列):开发期抛错", () => {
    expect(() => tableScrollOf({ scroll: undefined, columns: undefined, selection: 0, sized: false, virtualHeight: 300 })).toThrow(/columns/);
  });

  it("虚拟模式:x = 列宽之和、y = 表体高度,替换宿主 x / y,其余字段保留", () => {
    const result = tableScrollOf({
      scroll: { x: "max-content", y: 999, scrollToFirstRowOnChange: true },
      columns: COLUMNS,
      selection: 0,
      sized: false,
      virtualHeight: 300,
    });
    expect(result.scroll).toEqual({ x: 320, y: 300, scrollToFirstRowOnChange: true });
    expect(result.tableLayout).toBeUndefined();
    expect(tableScrollOf({ scroll: undefined, columns: COLUMNS, selection: 0, sized: true, virtualHeight: 300 }).tableLayout).toBe("fixed");
  });

  it("与 sortable 同用:开发期抛错", () => {
    expect(() => assertVirtualCombination({ height: 300 }, { onReorder: () => undefined })).toThrow(/virtual.*sortable/);
    expect(() => assertVirtualCombination(true, undefined)).not.toThrow();
    expect(() => assertVirtualCombination(undefined, { onReorder: () => undefined })).not.toThrow();
  });
});

describe("ClientTable virtual", () => {
  it("{ height }:antd 虚拟表体、表体高度 = height,一万行只渲染可见的少数几行", async () => {
    view = await mount(<ClientTable<Row> testId="big" columns={COLUMNS} rows={ROWS} rowKey="id" mobile="table" pagination={false} virtual={{ height: 300 }} />);
    expect(view.host.querySelector(".ant-table-virtual")).not.toBeNull();
    expect(holder()?.style.maxHeight).toBe("300px");
    // 测宽行静默化的 tbody 包装不能套到虚拟表体的滚动容器上(`<div><tbody>` 非法)。
    expect(holder()?.tagName).toBe("DIV");
    const rendered = view.host.querySelectorAll(".ant-table-row").length;
    expect(rendered).toBeGreaterThan(0);
    expect(rendered).toBeLessThan(100);
    // 固定高度不加填满父容器的框。
    expect(view.host.querySelector("[data-part='virtual-frame']")).toBeNull();
  });

  it("true:根节点填满父容器;量不到高度时表体用缺省高度", async () => {
    view = await mount(<ClientTable<Row> testId="fill" columns={COLUMNS} rows={ROWS} rowKey="id" mobile="table" pagination={false} virtual />);
    const root = view.host.querySelector<HTMLElement>("[data-test-id='fill']")!;
    expect(Array.from(root.classList)).toEqual(expect.arrayContaining(["flex", "h-full", "min-h-0", "flex-col"]));
    const frame = root.querySelector<HTMLElement>("[data-part='virtual-frame']")!;
    expect(Array.from(frame.classList)).toEqual(expect.arrayContaining(["min-h-0", "flex-1"]));
    expect(holder()?.style.maxHeight).toBe(`${VIRTUAL_FALLBACK_HEIGHT}px`);
  });

  it("true:表体高度 = 框高 − 表格其余部分(表头 / 分页)", async () => {
    const restore = stubSizes({ frame: 600, table: 540, body: 480 });
    try {
      view = await mount(<ClientTable<Row> testId="fill" columns={COLUMNS} rows={ROWS} rowKey="id" mobile="table" pagination={false} virtual />);
      expect(holder()?.style.maxHeight).toBe("540px");
    } finally {
      restore();
    }
  });

  it("true:先以卡片挂载再切到表格,表体高度按新挂上的框量(不停在缺省高度)", async () => {
    const FEW_ROWS = ROWS.slice(0, 300);
    const sizes = { frame: 600, table: 540, body: 480 };
    const restore = stubSizes(sizes);
    const node = (compact: boolean) => (
      <CompactLayoutProvider compact={compact}>
        {/* 卡片形态不虚拟化:一万行会画一万张卡,这里取几百行即可。 */}
        <ClientTable<Row> testId="fill" columns={COLUMNS} rows={FEW_ROWS} rowKey="id" pagination={false} virtual />
      </CompactLayoutProvider>
    );
    try {
      view = await mount(node(true));
      expect(holder()).toBeNull();
      await view.rerender(node(false));
      expect(holder()?.style.maxHeight).toBe("540px");
      // 表格 → 卡片 → 表格:观察器换到重新挂上的框。
      await view.rerender(node(true));
      sizes.frame = 700;
      await view.rerender(node(false));
      expect(holder()?.style.maxHeight).toBe("640px");
    } finally {
      restore();
    }
  });

  it("手机卡片形态不虚拟化", async () => {
    view = await mount(
      <CompactLayoutProvider compact>
        <ClientTable<Row> testId="cards" columns={COLUMNS} rows={ROWS.slice(0, 5)} rowKey="id" pagination={false} virtual={{ height: 300 }} />
      </CompactLayoutProvider>,
    );
    expect(view.host.querySelector(".ant-table-virtual")).toBeNull();
    expect(view.host.querySelector(".ant-table")).toBeNull();
  });
});

/** 表头 table 的内联宽度 = `scroll.x`。 */
function scrollX(): string | undefined {
  return view!.host.querySelector<HTMLElement>(".ant-table-thead")?.closest("table")?.style.width;
}

describe("ClientTable virtual:与列设置 / 行动画 / 排序的组合", () => {
  it("隐藏列改变 scroll.x;用户列宽在虚拟模式下不生效(0.96.0 起,虚拟表不出拖柄、表头表体不错位)", async () => {
    view = await mount(<ClientTable<Row> testId="w" columns={COLUMNS} rows={ROWS.slice(0, 3)} rowKey="id" mobile="table" pagination={false} virtual={{ height: 300 }} />);
    expect(scrollX()).toBe("320px");
    await view.rerender(
      <ClientTable<Row> testId="w" columns={COLUMNS} rows={ROWS.slice(0, 3)} rowKey="id" mobile="table" pagination={false} virtual={{ height: 300 }} columnState={{ order: [], hidden: ["amount"], widths: {} }} />,
    );
    expect(scrollX()).toBe("200px");
    await view.rerender(
      <ClientTable<Row> testId="w" columns={COLUMNS} rows={ROWS.slice(0, 3)} rowKey="id" mobile="table" pagination={false} virtual={{ height: 300 }} columnState={{ order: [], hidden: [], widths: { name: 300 } }} />,
    );
    expect(scrollX()).toBe("320px");
  });

  it("行动画在虚拟模式下关闭:删掉的行直接消失,没有离场类", async () => {
    const rows = ROWS.slice(0, 3);
    const node = (list: Row[]) => <ClientTable<Row> testId="m" columns={COLUMNS} rows={list} rowKey="id" mobile="table" pagination={false} rowMotion virtual={{ height: 300 }} />;
    view = await mount(node(rows));
    await view.rerender(node([rows[0]!, rows[2]!]));
    expect(view.host.querySelector(`.${ROW_EXIT_CLASS}`)).toBeNull();
    expect(view.host.querySelector("[data-row-key='r1']")).toBeNull();
  });

  it("<ClientTable virtual sortable>:开发期抛错", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await expect(
        mount(<ClientTable<Row> testId="s" columns={COLUMNS} rows={ROWS.slice(0, 3)} rowKey="id" mobile="table" pagination={false} virtual={{ height: 300 }} sortable={{ onReorder: () => undefined }} />),
      ).rejects.toThrow(/virtual.*sortable/);
    } finally {
      spy.mockRestore();
    }
  });

  it("{ height: 0 }:开发期抛错(否则 rc-virtual-list 静默地不虚拟化)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await expect(mount(<ClientTable<Row> testId="z" columns={COLUMNS} rows={ROWS.slice(0, 3)} rowKey="id" mobile="table" pagination={false} virtual={{ height: 0 }} />)).rejects.toThrow(/virtual\.height/);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("填满模式:父容器没有确定高度", () => {
  it("框高随内容走(框 = 表格外层):先空后满,表体仍是缺省高度,不锁成小值", async () => {
    const sizes = { frame: 60, table: 60, body: 0 };
    const restore = stubSizes(sizes);
    try {
      const node = (rows: Row[]) => <ClientTable<Row> testId="fill" columns={COLUMNS} rows={rows} rowKey="id" mobile="table" pagination={false} virtual />;
      view = await mount(node([]));
      Object.assign(sizes, { frame: 540, table: 540, body: 480 });
      await view.rerender(node(ROWS));
      expect(holder()?.style.maxHeight).toBe(`${VIRTUAL_FALLBACK_HEIGHT}px`);
      Object.assign(sizes, { frame: 100, table: 100, body: 40 });
      await view.rerender(node(ROWS.slice(0, 1)));
      await view.rerender(node(ROWS));
      expect(holder()?.style.maxHeight).toBe(`${VIRTUAL_FALLBACK_HEIGHT}px`);
    } finally {
      restore();
    }
  });

  it("有确定高度:空表时不按空表推算,有行后按框高收敛", async () => {
    // 空表时表格外层 160(空状态)、没有虚拟表体:不能按 600 − 160 推算。
    const sizes = { frame: 600, table: 160, body: 0 };
    const restore = stubSizes(sizes);
    try {
      const node = (rows: Row[]) => <ClientTable<Row> testId="fill" columns={COLUMNS} rows={rows} rowKey="id" mobile="table" pagination={false} virtual />;
      view = await mount(node([]));
      expect(holder()).toBeNull();
      Object.assign(sizes, { body: 100 });
      await view.rerender(node(ROWS));
      expect(holder()?.style.maxHeight).toBe("540px");
    } finally {
      restore();
    }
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

describe("DataTable virtual", () => {
  it("同一套:antd 虚拟表体 + 表体高度 + scroll.x", async () => {
    const page = { items: ROWS.slice(0, 50), page: 1, pageSize: 50, total: 50 };
    view = await mount(<DataTable<Row> testId="dt" columns={COLUMNS} page={page} query={stubQuery()} rowKey="id" mobile="table" virtual={{ height: 260 }} />);
    expect(view.host.querySelector(".ant-table-virtual")).not.toBeNull();
    expect(holder()?.style.maxHeight).toBe("260px");
    expect(scrollX()).toBe("320px");
  });
});

describe("DataTableShell virtual", () => {
  it("同一套:antd 虚拟表体 + 表体高度", async () => {
    view = await mount(<DataTableShell<Row> testId="shell" columns={COLUMNS} dataSource={ROWS} rowKey="id" virtual={{ height: 240 }} />);
    expect(view.host.querySelector(".ant-table-virtual")).not.toBeNull();
    expect(holder()?.style.maxHeight).toBe("240px");
  });
});

/** 桩:框的 clientHeight、antd 表格外层与虚拟表体的边框盒高度。 */
function stubSizes(sizes: { frame: number; table: number; body: number }): () => void {
  const client = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  const rect = HTMLElement.prototype.getBoundingClientRect;
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "virtual-frame" ? sizes.frame : 0;
    },
  });
  HTMLElement.prototype.getBoundingClientRect = function stubbed(this: HTMLElement) {
    const height = this.classList.contains("ant-table-wrapper") ? sizes.table : this.classList.contains("ant-table-tbody-virtual-holder") ? sizes.body : 0;
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: height, width: height > 0 ? 400 : 0, height, toJSON: () => ({}) } as DOMRect;
  };
  return () => {
    if (client) Object.defineProperty(HTMLElement.prototype, "clientHeight", client);
    HTMLElement.prototype.getBoundingClientRect = rect;
  };
}
