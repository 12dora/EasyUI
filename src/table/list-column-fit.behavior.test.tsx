// @vitest-environment happy-dom
/**
 * 用户风险:工作台「待审核发票」的客户列按 220px 全称档画,短名字后面一大片空白、余量又摊给所有列;
 * 长名字没有上限会把操作列挤出卡片;换页 / 刷新后列宽不跟着新内容走。
 * 钉住 `ClientTable` / `DataTable` 的列 `fit` / `grow`:短名字列 = 文字 + 内边距;长名字夹在上限并省略;余量落在 `grow` 列
 * (不再被 rc-table 按比例拉宽);没有 `grow` 列时表格按列宽之和画(右侧留白);容器放不下时省略列先收窄;行变了重量。
 * happy-dom 不排版:文字宽按估算字宽(`textWidthUnits` × 7px)模拟 Range 的量值,容器宽模拟表格根节点的 `clientWidth`。
 */
import { act } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { mount, type MountedView } from "../enterprise/behavior-test-utils";
import { CompactLayoutProvider } from "../primitives/use-compact-layout";
import { textWidthUnits } from "../primitives/content-width";
import { SkeletonDelayProvider } from "../primitives/skeleton-delay";
import { ClientTable, type ClientTableProps } from "./client-table";
import { actionsColumn } from "./column-preset-actions";
import { DataTable, type DataTableLabels } from "./data-table";
import { headerMinWidthOf } from "./node-text";
import { SIZED_TABLE_CLASS } from "./table-scroll";
import { withEllipsis, type MobileColumn } from "./table-columns";
import { parseTableQuery, tableListParams, type Page, type TableQuery } from "./table-query";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const UNIT_PX = 7;
const textPx = (text: string) => textWidthUnits(text) * UNIT_PX;

const LABELS: DataTableLabels = { search: "Search", reset: "Reset", filter: "Filter", sortAsc: "Asc", sortDesc: "Desc", empty: "Empty", pageSize: "/ page" };

interface Row {
  id: string;
  name: string;
  amount: string;
}

const originalCreateRange = document.createRange.bind(document);

function rect(width: number): DOMRect {
  return { left: 0, top: 0, right: width, bottom: 20, width, height: 20, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
}

let container = 1000;
/** 字宽倍数(模拟字体加载完后字变宽)。 */
let scale = 1;
let view: MountedView | null = null;

/** 文字左缘:最近的 `data-left` 祖先给的偏移(模拟前导的展开箭头 / 图标);没有时 0。 */
function leftOf(node: Node): number {
  const host = node.parentElement?.closest("[data-left]");
  return host ? Number(host.getAttribute("data-left")) : 0;
}

beforeEach(() => {
  container = 1000;
  scale = 1;
  document.createRange = () => {
    const range = originalCreateRange();
    range.getBoundingClientRect = () => {
      const left = leftOf(range.startContainer);
      const width = textPx(range.startContainer.textContent ?? "") * scale;
      return { ...rect(left + width), left, width, x: left } as DOMRect;
    };
    return range;
  };
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.getAttribute("data-part") === "table-root" ? container : 0;
    },
  });
});

afterEach(async () => {
  await view?.unmount();
  view = null;
  document.createRange = originalCreateRange;
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

const nameColumn = (max = 220): MobileColumn<Row> => withEllipsis<Row>({ title: "客户", dataIndex: "name", key: "name" }, { fit: { max } });
const AMOUNT: MobileColumn<Row> = { title: "金额", dataIndex: "amount", key: "amount", width: 128 };
const actions = (grow?: number): MobileColumn<Row> => actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "audit", label: "审核" }], width: "one", grow });

const GROW_COLUMNS = [nameColumn(), AMOUNT, actions(1)];
const NO_GROW_COLUMNS = [nameColumn(), AMOUNT, actions()];

const SHORT: Row[] = [
  { id: "a", name: "示例贸易" },
  { id: "b", name: "张三建材有限公司" },
].map((row) => ({ ...row, amount: "100.00" }));

const LONG_NAME = "示例新材料科技股份有限公司华东分公司第一事业部";

function root(testId: string): HTMLElement {
  return view!.host.querySelector(`[data-test-id='${testId}']`) as HTMLElement;
}

function colWidths(testId: string): number[] {
  const table = root(testId).querySelector("table") as HTMLTableElement;
  return Array.from(table.querySelectorAll("colgroup col"), (col) => Number.parseFloat((col as HTMLElement).style.width) || 0);
}

const pxOf = (value: string) => Number.parseFloat(value) || 0;

/** 首个数据格左右的内边距 + 边框(happy-dom 按注入的样式算;与实现同口径)。 */
function cellPadding(testId: string): number {
  const td = root(testId).querySelector("tbody td[data-fit-col]") as HTMLElement;
  const style = getComputedStyle(td);
  return pxOf(style.paddingLeft) + pxOf(style.paddingRight) + pxOf(style.borderLeftWidth) + pxOf(style.borderRightWidth);
}

/** 名称列的下限:最小列宽 64 与首列表头所需取大。 */
const NAME_MIN = Math.max(64, headerMinWidthOf({ title: "客户" }, true));

type Extra = Partial<Omit<ClientTableProps<Row>, "rows" | "state" | "loading" | "columns">>;

async function renderClient(rows: Row[], columns: MobileColumn<Row>[] = GROW_COLUMNS, extra: Extra = {}) {
  const node = <ClientTable<Row> testId="fit-client" rowKey="id" columns={columns} rows={rows} labels={LABELS} pagination={false} mobile="table" {...extra} />;
  if (view) await view.rerender(node);
  else view = await mount(node);
}

function nameWidth(): number {
  return colWidths("fit-client")[0] ?? 0;
}

describe("ClientTable — fit / grow", () => {
  it("短名字:列宽 = 最长名字 + 单元格内边距(不是 220 档);测量后格子不留 nowrap", async () => {
    await renderClient(SHORT);
    const expected = Math.ceil(textPx("张三建材有限公司") + cellPadding("fit-client"));
    expect(colWidths("fit-client")[0]).toBe(Math.max(NAME_MIN, expected));
    expect(colWidths("fit-client")[0]).toBeLessThan(220);
    const td = root("fit-client").querySelector("tbody td[data-fit-col='name']") as HTMLElement;
    expect(td.style.whiteSpace).toBe("");
    expect(root("fit-client").classList.contains("eui-fit-measuring")).toBe(false);
  });

  it("长名字:夹在上限 220,单元格省略(钳位宽跟随列宽)", async () => {
    await renderClient([{ id: "x", name: LONG_NAME, amount: "1.00" }]);
    expect(colWidths("fit-client")[0]).toBe(220);
    const clamp = root("fit-client").querySelector("[data-part='clamp-cell']") as HTMLElement;
    expect(clamp.style.getPropertyValue("--cell-clamp-w")).toBe("100%");
  });

  it("余量落在 grow 列(操作列不写数字宽),表格撑满容器而不是按比例拉宽各列", async () => {
    await renderClient(SHORT);
    const widths = colWidths("fit-client");
    expect(widths[1]).toBe(128);
    // rc-table 不给末尾没有宽度的列写 `<col>`:操作列没有数字宽,剩余宽度归它。
    expect(widths[2] ?? 0).toBe(0);
    expect(root("fit-client").className).not.toContain(SIZED_TABLE_CLASS);
    expect(root("fit-client").querySelector("table")?.style.tableLayout).toBe("fixed");
  });

  it("没有 grow 列:各列数字宽、表格按列宽之和画(余量留在右侧)", async () => {
    await renderClient(SHORT, NO_GROW_COLUMNS);
    const widths = colWidths("fit-client");
    expect(widths[1]).toBe(128);
    expect(widths[2]).toBe(120);
    expect(root("fit-client").className).toContain(SIZED_TABLE_CLASS);
  });

  it("容器放不下:省略的名称列先往下限收窄,其余列保持宽度", async () => {
    container = 300;
    await renderClient([{ id: "x", name: LONG_NAME, amount: "1.00" }]);
    const widths = colWidths("fit-client");
    expect(widths[0]).toBe(NAME_MIN);
    expect(widths[1]).toBe(128);
  });

  it("行变了(刷新 / 换页):重量", async () => {
    await renderClient(SHORT);
    const before = colWidths("fit-client")[0] ?? 0;
    const wider = "示例新材料科技股份公司";
    await renderClient([...SHORT, { id: "c", name: wider, amount: "1.00" }]);
    const after = colWidths("fit-client")[0] ?? 0;
    expect(after).toBeGreaterThan(before);
    expect(after).toBe(Math.min(220, Math.ceil(textPx(wider) + cellPadding("fit-client"))));
  });

  it("没写 fit / grow:表格照旧(不定宽布局、不带测量标记)", async () => {
    await renderClient(SHORT, [withEllipsis<Row>({ title: "客户", dataIndex: "name", key: "name" }, 220), AMOUNT]);
    expect(root("fit-client").querySelector("td[data-fit-col]")).toBeNull();
    expect(root("fit-client").querySelector("table")?.style.tableLayout).not.toBe("fixed");
    expect(colWidths("fit-client")[0]).toBe(220);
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

const QUERY = stubQuery();

function pageOf(items: Row[]): Page<Row> {
  return { items, page: 1, pageSize: 20, total: items.length };
}

async function renderData(page: Page<Row>) {
  const node = (
    <SkeletonDelayProvider delayMs={0}>
      <DataTable<Row>
        testId="fit-data"
        rowKey="id"
        columns={[nameColumn(), AMOUNT]}
        actions={{ title: "操作", width: "one", grow: 1, items: () => [{ key: "audit", label: "审核" }] }}
        page={page}
        query={QUERY}
        labels={LABELS}
        mobile="table"
      />
    </SkeletonDelayProvider>
  );
  if (view) await view.rerender(node);
  else view = await mount(node);
}

describe("DataTable — fit / grow", () => {
  it("名称列按本页内容定宽,余量给 actions.grow 的操作列;换页后重量", async () => {
    await renderData(pageOf(SHORT));
    const first = colWidths("fit-data");
    expect(first[0]).toBe(Math.max(NAME_MIN, Math.ceil(textPx("张三建材有限公司") + cellPadding("fit-data"))));
    expect(first[2] ?? 0).toBe(0);
    expect(root("fit-data").className).not.toContain(SIZED_TABLE_CLASS);
    await renderData(pageOf([{ id: "z", name: LONG_NAME, amount: "1.00" }]));
    expect(colWidths("fit-data")[0]).toBe(220);
  });
});

describe("ClientTable — fit / grow:量宽口径", () => {
  it("刚好放得下(余量 < 24px):名称列不被收窄,操作列不写宽(表格撑满,没有右侧死区)", async () => {
    await renderClient(SHORT);
    const fitted = nameWidth();
    // 容量 = 名称 + 金额 128 + 操作 120 + 10px。
    container = fitted + 128 + 120 + 10;
    await view!.unmount();
    view = null;
    await renderClient(SHORT);
    expect(nameWidth()).toBe(fitted);
    expect(colWidths("fit-client")[2] ?? 0).toBe(0);
    expect(root("fit-client").className).not.toContain(SIZED_TABLE_CLASS);
  });

  it("前导内容(展开箭头 / 图标)算进列宽:最左字到格内容盒左缘的距离", async () => {
    const column: MobileColumn<Row> = { title: "客户", dataIndex: "name", key: "name", fit: true, render: (value: unknown) => <span data-left="40">{String(value)}</span> };
    await renderClient(SHORT, [column, AMOUNT]);
    const td = root("fit-client").querySelector("tbody td[data-fit-col]") as HTMLElement;
    const style = getComputedStyle(td);
    const lead = Math.max(0, 40 - pxOf(style.paddingLeft) - pxOf(style.borderLeftWidth));
    expect(nameWidth()).toBe(Math.max(NAME_MIN, Math.ceil(lead + textPx("张三建材有限公司") + cellPadding("fit-client"))));
  });

  it("格的边框计入;读屏专用文字不计入;宿主 onCell 的属性保留", async () => {
    const column: MobileColumn<Row> = {
      title: "客户",
      dataIndex: "name",
      key: "name",
      fit: true,
      onCell: () => ({ className: "host-cell", style: { borderLeft: "3px solid", borderRight: "5px solid" } }),
      render: (value: unknown) => (
        <>
          <span className="sr-only">很长很长很长很长很长很长的读屏说明</span>
          <span>{String(value)}</span>
        </>
      ),
    };
    await renderClient(SHORT, [column, AMOUNT]);
    const td = root("fit-client").querySelector("tbody td[data-fit-col]") as HTMLElement;
    expect(td.classList.contains("host-cell")).toBe(true);
    expect(cellPadding("fit-client")).toBeGreaterThanOrEqual(8);
    expect(nameWidth()).toBe(Math.max(NAME_MIN, Math.ceil(textPx("张三建材有限公司") + cellPadding("fit-client"))));
  });

});

describe("ClientTable — fit / grow 与展开、列设置", () => {
  it("明细行表(expandedRowRender):fit 列照样画 EasyUI 箭头,不退回 antd 独立展开列", async () => {
    await renderClient(SHORT, GROW_COLUMNS, { expandable: { expandedRowRender: (row) => <div>{row.name} 明细</div> } });
    expect(root("fit-client").querySelector(".ant-table-row-expand-icon-cell, col.ant-table-expand-icon-col")).toBeNull();
    const first = root("fit-client").querySelector("tr[data-row-key='a'] td") as HTMLElement;
    expect(first.getAttribute("data-fit-col")).toBe("name");
    expect(first.querySelector("[data-part='expand-toggle']")).not.toBeNull();
  });

  it("列设置隐藏的列不计:隐藏金额后名称列少收窄", async () => {
    container = 300;
    const rows = [{ id: "x", name: LONG_NAME, amount: "1.00" }];
    await renderClient(rows, GROW_COLUMNS, { columnState: { order: [], hidden: [], widths: {} } });
    expect(nameWidth()).toBe(NAME_MIN);
    await renderClient(rows, GROW_COLUMNS, { columnState: { order: [], hidden: ["amount"], widths: {} } });
    // 220 + 120 = 340 > 300:只收 40。
    expect(nameWidth()).toBe(180);
  });

  it("有用户列宽:数据列按用户列宽,不再按内容定宽(不带测量标记);只有操作列仍实测", async () => {
    await renderClient(SHORT, GROW_COLUMNS, { columnState: { order: [], hidden: [], widths: { name: 150, amount: 128, actions: 120 } } });
    const measured = Array.from(root("fit-client").querySelectorAll("td[data-fit-col]"), (td) => td.getAttribute("data-cell"));
    expect(measured.length).toBeGreaterThan(0);
    expect(measured.every((cell) => cell === "actions")).toBe(true);
    expect(nameWidth()).toBe(150);
  });

});

describe("ClientTable — fit / grow 的重量时机", () => {
  it("字体加载完:重量", async () => {
    const handlers: (() => void)[] = [];
    const fonts = { status: "loaded", ready: Promise.resolve(), addEventListener: (_type: string, fn: () => void) => handlers.push(fn), removeEventListener: () => undefined };
    Object.defineProperty(document, "fonts", { configurable: true, value: fonts });
    try {
      await renderClient(SHORT);
      const before = nameWidth();
      scale = 1.25;
      await act(async () => {
        for (const handler of handlers) handler();
      });
      expect(nameWidth()).toBeGreaterThan(before);
    } finally {
      delete (document as { fonts?: unknown }).fonts;
    }
  });

  it("展开树形子行(表体行增减):重量", async () => {
    type TreeRow = Row & { children?: TreeRow[] };
    const tree: TreeRow[] = [{ id: "p", name: "示例贸易", amount: "1.00", children: [{ id: "c", name: "示例贸易华东销售分公司", amount: "1.00" }] }];
    await renderClient(tree, GROW_COLUMNS, { expandable: { expandedRowKeys: [] } });
    const before = nameWidth();
    // 行数组不变(身份相同),只有表体多出子行:靠观察表体行增减重量。
    await renderClient(tree, GROW_COLUMNS, { expandable: { expandedRowKeys: ["p"] } });
    expect(root("fit-client").querySelector("tr[data-row-key='c']")).not.toBeNull();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(nameWidth()).toBeGreaterThan(before);
  });

  it("本地翻页:新一页的内容重量", async () => {
    const rows = [
      { id: "a", name: "示例贸易", amount: "1.00" },
      { id: "b", name: "示例贸易华东销售分公司", amount: "1.00" },
    ];
    await renderClient(rows, GROW_COLUMNS, { pagination: { pageSize: 1, showSizeChanger: false } });
    const before = nameWidth();
    const next = root("fit-client").querySelector(".ant-pagination-item-2") as HTMLElement;
    await act(async () => {
      next.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(root("fit-client").querySelector("tr[data-row-key='b']")).not.toBeNull();
    expect(nameWidth()).toBeGreaterThan(before);
  });

});

describe("ClientTable — fit / grow 在虚拟、卡片、服务端", () => {
  it("虚拟滚动:格是 <div> 也照样量", async () => {
    await renderClient(SHORT, GROW_COLUMNS, { virtual: { height: 300 } });
    const cell = root("fit-client").querySelector("div[data-fit-col='name']") as HTMLElement;
    expect(cell).not.toBeNull();
    const style = getComputedStyle(cell);
    const chrome = pxOf(style.paddingLeft) + pxOf(style.paddingRight) + pxOf(style.borderLeftWidth) + pxOf(style.borderRightWidth);
    const header = root("fit-client").querySelector("table col") as HTMLElement;
    expect(Number.parseFloat(header.style.width)).toBe(Math.max(NAME_MIN, Math.ceil(textPx("张三建材有限公司") + chrome)));
  });

  it("手机卡片:不量、不定宽(没有测量标记)", async () => {
    const node = (
      <CompactLayoutProvider compact>
        <ClientTable<Row> testId="fit-client" rowKey="id" columns={GROW_COLUMNS} rows={SHORT} labels={LABELS} pagination={false} />
      </CompactLayoutProvider>
    );
    view = await mount(node);
    expect(root("fit-client").querySelector("[data-fit-col]")).toBeNull();
    expect(root("fit-client").querySelector("table")).toBeNull();
  });

  it("服务端渲染:不碰 DOM、不抛错", () => {
    const html = renderToString(<ClientTable<Row> testId="fit-ssr" rowKey="id" columns={GROW_COLUMNS} rows={SHORT} labels={LABELS} pagination={false} mobile="table" />);
    expect(html).toContain("张三建材有限公司");
  });
});

describe("ClientTable — fit / grow 的列宽之和与图标", () => {
  it("grow 列不写宽,但它的基础宽照样计入 scroll.x(表格宽 = 各列基础宽之和)", async () => {
    await renderClient(SHORT);
    const table = root("fit-client").querySelector("table") as HTMLTableElement;
    expect(Number.parseFloat(table.style.width)).toBe(nameWidth() + 128 + 120);
  });

  it("末尾的图标(svg)算进列宽", async () => {
    const original = SVGElement.prototype.getBoundingClientRect;
    SVGElement.prototype.getBoundingClientRect = function (this: SVGElement) {
      const left = Number(this.getAttribute("data-left") ?? 0);
      return { ...rect(left + 12), left, width: 12, x: left } as DOMRect;
    };
    try {
      const column: MobileColumn<Row> = {
        title: "客户",
        dataIndex: "name",
        key: "name",
        fit: true,
        render: (value: unknown) => (
          <span>
            {String(value)}
            <svg data-left={textPx(String(value)) + 4} />
          </span>
        ),
      };
      await renderClient(SHORT, [column, AMOUNT]);
      expect(nameWidth()).toBe(Math.max(NAME_MIN, Math.ceil(textPx("张三建材有限公司") + 16 + cellPadding("fit-client"))));
    } finally {
      SVGElement.prototype.getBoundingClientRect = original;
    }
  });
});

describe("ClientTable — fit / grow 每次提交只量一次", () => {
  function countRanges(): { count: () => number } {
    let calls = 0;
    const counted = document.createRange;
    document.createRange = () => {
      calls += 1;
      return counted();
    };
    return { count: () => calls };
  }

  it("行变了:布局阶段量一次,表体观察器不在下一个微任务里再量", async () => {
    await renderClient(SHORT);
    const ranges = countRanges();
    await renderClient([...SHORT, { id: "c", name: "示例新材料科技股份公司", amount: "1.00" }]);
    const afterCommit = ranges.count();
    expect(afterCommit).toBeGreaterThan(0);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(ranges.count()).toBe(afterCommit);
  });

  it("展开明细行(不是数据行):不重量", async () => {
    const detail = (row: Row) => <div>{row.name} 明细</div>;
    await renderClient(SHORT, GROW_COLUMNS, { expandable: { expandedRowRender: detail, expandedRowKeys: [] } });
    const ranges = countRanges();
    await renderClient(SHORT, GROW_COLUMNS, { expandable: { expandedRowRender: detail, expandedRowKeys: ["a"] } });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(root("fit-client").textContent).toContain("示例贸易 明细");
    expect(ranges.count()).toBe(0);
  });
});
