/**
 * 用户风险:工作台窄卡片里「客户」列按 220px 全称档画、余量又摊给所有列,短名字后面一大片空白;全宽列表同样;
 * 放不下时整表横向滚动而不是先收窄名称列。
 * 钉住列表表格 `fit` / `grow` 的纯计算(与 EditableTable 共用 `column-fit`):上下限夹取、表头下限、余量只给 `grow` 列、
 * 没有 `grow` 时右侧留白、放不下时省略的 `fit` 列先收窄、数字宽 + `grow` 照样分余量、`fit` 列的格带测量标记。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ColumnsType } from "antd/es/table";
import { describe, expect, it } from "vitest";

import { actionsColumn } from "./column-preset-actions";
import { hostOnCellOf } from "./cell-controls";
import { DEFAULT_MIN_COLUMN_WIDTH, applyColumnState } from "./column-state";
import { FIT_CELL_ATTR, isListWeighted, listFitKeys, listFittedColumns } from "./table-column-layout";
import { columnWidthSum, virtualWidthSum } from "./table-scroll";
import { FIT_MAX_WIDTH, GROW_SLACK, fitWidthOfSpec, scrollFloorOf, weightedSizesOfSpecs, type FitSpec } from "./width-budget";
import { headerMinWidthOf } from "./node-text";
import { withEllipsis, type MobileColumn } from "./table-columns";

interface Row {
  id: string;
  name: string;
  code: string;
  amount: string;
}

const spec = (overrides: Partial<FitSpec>): FitSpec => ({
  key: "k",
  width: undefined,
  fit: undefined,
  grow: undefined,
  header: 0,
  floor: 0,
  base: 0,
  defaultGrow: 0,
  ...overrides,
});

describe("fitWidthOfSpec — 上下限", () => {
  it("夹在 [max(min, 表头), max ?? FIT_MAX_WIDTH];没量到取下限", () => {
    const name = spec({ fit: { max: 220 }, floor: 64, header: 52 });
    expect(fitWidthOfSpec(name, undefined)).toBe(64);
    expect(fitWidthOfSpec(name, 30)).toBe(64);
    expect(fitWidthOfSpec(name, 130.2)).toBe(131);
    expect(fitWidthOfSpec(name, 900)).toBe(220);
    expect(fitWidthOfSpec(spec({ fit: true }), 900)).toBe(FIT_MAX_WIDTH);
  });

  it("表头所需永远是下限(压过 fit.min)", () => {
    expect(fitWidthOfSpec(spec({ fit: { min: 40 }, header: 96 }), 10)).toBe(96);
  });
});

describe("weightedSizesOfSpecs — 列表表格(shrink,按真实容量)", () => {
  const name = spec({ key: "name", fit: { max: 220 }, floor: 64, header: 52, shrinkable: true });
  const amount = spec({ key: "amount", width: 128 });
  const actions = spec({ key: "actions", grow: 1, base: 120 });
  const shrink = { shrink: true } as const;

  it("余量只给 grow 列:最后一个可伸展列不写数字宽(表格正好撑满)", () => {
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 100 }, { available: 1000, reserved: 0 }, shrink);
    expect(sizes.map((size) => size.width)).toEqual([100, 128, undefined]);
  });

  it("刚好放得下(余量 < 24px):不收窄、不留死区,grow 列仍不写宽", () => {
    // 100 + 128 + 120 = 348;容量 358:余量 10px。
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 100 }, { available: 358, reserved: 0 }, shrink);
    expect(sizes.map((size) => size.width)).toEqual([100, 128, undefined]);
  });

  it("没有 grow 列:各列都是数字宽(表格按列宽之和画,余量留在右侧)", () => {
    const sizes = weightedSizesOfSpecs([name, amount, spec({ key: "actions", width: 120 })], { name: 100 }, { available: 1000, reserved: 0 }, shrink);
    expect(sizes.map((size) => size.width)).toEqual([100, 128, 120]);
    expect(sizes.every((size) => size.minWidth === undefined)).toBe(true);
  });

  it("放不下:省略的 fit 列按真实缺口收窄(不多收 24px),别的列不动", () => {
    // 基础宽 220 + 128 + 120 = 468;容量 400 → 缺 68,名称列从 220 收到 152,合计正好 400。
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 500 }, { available: 400, reserved: 0 }, shrink);
    expect(sizes.map((size) => size.width)).toEqual([152, 128, 120]);
  });

  it("收到下限还放不下:停在下限,横向滚动", () => {
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 500 }, { available: 200, reserved: 0 }, shrink);
    expect(sizes.map((size) => size.width)).toEqual([64, 128, 120]);
  });

  it("没有 grow 列时同样先收窄;不省略的 fit 列不收", () => {
    const code = spec({ key: "code", fit: true, floor: 64 });
    const sizes = weightedSizesOfSpecs([name, code, amount], { name: 220, code: 180 }, { available: 500, reserved: 0 }, shrink);
    // 220 + 180 + 128 = 528;容量 500 → 缺 28,只收名称列。
    expect(sizes.map((size) => size.width)).toEqual([192, 180, 128]);
  });

  it("多个可收窄列:按各自余地比例摊,整像素合计正好等于缺口,不低于各自下限", () => {
    const a = spec({ key: "a", fit: true, floor: 64, shrinkable: true });
    const b = spec({ key: "b", fit: { min: 80.5 }, floor: 64, shrinkable: true });
    const c = spec({ key: "c", fit: true, floor: 64, shrinkable: true });
    // 基础宽 200 / 200 / 100;余地 136 / 119 / 36(b 的下限取整为 81)。
    const sizes = weightedSizesOfSpecs([a, b, c], { a: 200, b: 200, c: 100 }, { available: 499, reserved: 0 }, shrink);
    const widths = sizes.map((size) => size.width ?? 0);
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(499);
    expect(widths[1]).toBeGreaterThanOrEqual(81);
    const deep = weightedSizesOfSpecs([a, b, c], { a: 200, b: 200, c: 100 }, { available: 10, reserved: 0 }, shrink);
    expect(deep.map((size) => size.width)).toEqual([64, 81, 64]);
  });

  it("多个 grow 列按 1:2 分余量,最后一个不写宽", () => {
    const left = spec({ key: "l", grow: 1, base: 100 });
    const right = spec({ key: "r", grow: 2, base: 100 });
    const sizes = weightedSizesOfSpecs([left, amount, right], {}, { available: 1000, reserved: 0 }, shrink);
    const leftover = 1000 - 328 - GROW_SLACK;
    expect(sizes[0]?.width).toBe(100 + Math.floor(leftover / 3));
    expect(sizes[2]?.width).toBeUndefined();
  });

  it("预留宽(勾选列等)计入容量", () => {
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 220 }, { available: 500, reserved: 32 }, shrink);
    // 容量 468 = 220 + 128 + 120:正好放下,不收。
    expect(sizes.map((size) => size.width)).toEqual([220, 128, undefined]);
    const tight = weightedSizesOfSpecs([name, amount, actions], { name: 220 }, { available: 499, reserved: 32 }, shrink);
    expect(tight[0]?.width).toBe(219);
  });

  it("容器还没量到:grow 列不写宽,其余基础宽,不收窄", () => {
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 500 }, { available: 0, reserved: 0 }, shrink);
    expect(sizes.map((size) => size.width)).toEqual([220, 128, undefined]);
  });

  it("不收窄(EditableTable 口径):放不下时停在基础宽", () => {
    const sizes = weightedSizesOfSpecs([name, amount, actions], { name: 500 }, { available: 400, reserved: 0 });
    expect(sizes.map((size) => size.width)).toEqual([220, 128, 120]);
  });
});

describe("listFittedColumns — 落回 MobileColumn", () => {
  const nameColumn = withEllipsis<Row>({ title: "客户", dataIndex: "name", key: "name" }, { fit: { max: 220 } });
  const codeColumn: MobileColumn<Row> = { title: "发票号", dataIndex: "code", key: "code", fit: true };
  const amountColumn: MobileColumn<Row> = { title: "金额", dataIndex: "amount", key: "amount", width: 128 };
  const actions = actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "audit", label: "审核" }], width: "one", grow: 1 });

  it("没写 fit / grow:原样返回(同一个数组)", () => {
    const columns: ColumnsType<Row> = [amountColumn, { title: "备注", dataIndex: "remark" }];
    expect(isListWeighted(columns)).toBe(false);
    expect(listFittedColumns(columns, {}, { available: 1000, reserved: 0 })).toBe(columns);
  });

  it("withEllipsis + fit:不写数字宽、列上带 fit;数字写法照旧", () => {
    expect(nameColumn.width).toBeUndefined();
    expect(nameColumn.fit).toEqual({ max: 220 });
    expect(withEllipsis<Row>({ title: "客户", dataIndex: "name" }, 220).width).toBe(220);
    expect(listFitKeys([nameColumn, codeColumn, amountColumn])).toEqual(["name", "code"]);
  });

  it("数字宽 fit 不量;数字宽 + grow 照样分余量(操作列档位宽当基础宽)", () => {
    const columns = [nameColumn, codeColumn, amountColumn, actions] as ColumnsType<Row>;
    const header = headerMinWidthOf({ title: "客户" }, true);
    const sized = listFittedColumns(columns, { name: 150, code: 190 }, { available: 1000, reserved: 0 }) as MobileColumn<Row>[];
    expect(sized.map((column) => column.width)).toEqual([Math.max(150, header), 190, 128, undefined]);
    // 不改 minWidth:拖宽下限仍是列自己的(这里没写)。
    expect(sized[3]?.minWidth).toBe(actions.minWidth);
    expect(listFitKeys([{ ...codeColumn, width: 200 }])).toEqual([]);
  });

  it("fit 列的格带测量标记,宿主 onCell 的属性保留", () => {
    const host: MobileColumn<Row> = { ...codeColumn, onCell: () => ({ className: "host" }) };
    const sized = listFittedColumns([host] as ColumnsType<Row>, {}, { available: 0, reserved: 0 }) as MobileColumn<Row>[];
    const cell = sized[0]?.onCell?.({ id: "1", name: "", code: "", amount: "" }, 0) as Record<string, unknown>;
    expect(cell).toMatchObject({ className: "host", [FIT_CELL_ATTR]: "code" });
  });

  it("宿主 minWidth 保留;隐藏列不计、不写宽", () => {
    const columns = [{ ...codeColumn, minWidth: 90 }, { ...amountColumn, hidden: true }, actions] as ColumnsType<Row>;
    const sized = listFittedColumns(columns, { code: 100 }, { available: 300, reserved: 0 }) as MobileColumn<Row>[];
    expect(sized[0]).toMatchObject({ width: 100, minWidth: 90 });
    expect(sized[1]).toMatchObject({ width: 128, hidden: true });
    // 100 + 120 ≤ 300:不受隐藏的 128 影响,操作列不写宽。
    expect(sized[2]?.width).toBeUndefined();
  });

  it("列组:下钻到叶子定宽,组结构不变", () => {
    const columns = [{ title: "单据", key: "doc", children: [codeColumn, amountColumn] }, actions] as unknown as ColumnsType<Row>;
    const sized = listFittedColumns(columns, { code: 150 }, { available: 1000, reserved: 0 }) as unknown as { children?: MobileColumn<Row>[]; width?: number }[];
    expect(sized[0]?.children?.map((column) => column.width)).toEqual([150, 128]);
    expect(sized[1]?.width).toBeUndefined();
  });

  it("fit 列的 onCell 包装不算宿主 onCell(展开箭头照常落在这一列)", () => {
    const sized = listFittedColumns([codeColumn] as ColumnsType<Row>, {}, { available: 0, reserved: 0 }) as MobileColumn<Row>[];
    expect(sized[0]?.onCell).toBeTypeOf("function");
    expect(hostOnCellOf(sized[0] as MobileColumn<Row>)).toBeUndefined();
    const host = () => ({ rowSpan: 2 });
    const hosted = listFittedColumns([{ ...codeColumn, onCell: host }] as ColumnsType<Row>, {}, { available: 0, reserved: 0 }) as MobileColumn<Row>[];
    expect(hostOnCellOf(hosted[0] as MobileColumn<Row>)).toBe(host);
  });

  it("withEllipsis 数字写法重新包一个按内容定宽的列:回到固定宽、不再可收窄", () => {
    const rewrapped = withEllipsis<Row>(nameColumn, 180);
    expect(rewrapped.width).toBe(180);
    const sized = listFittedColumns([rewrapped, codeColumn] as ColumnsType<Row>, { code: 150 }, { available: 200, reserved: 0 }) as MobileColumn<Row>[];
    // 放不下也不收 180 的列(数字宽)。
    expect(sized[0]?.width).toBe(180);
  });

  it("applyColumnState 隐藏的列(列设置)在按内容定宽里不计", () => {
    const applied = applyColumnState([nameColumn, amountColumn, actions] as ColumnsType<Row>, { order: [], hidden: ["amount"], widths: {} });
    expect(isListWeighted(applied)).toBe(true);
    const sized = listFittedColumns(applied, { name: 150 }, { available: 280, reserved: 0 }) as MobileColumn<Row>[];
    // 150 + 120 ≤ 280:名称列不收窄。
    expect(sized[0]?.width).toBe(150);
  });

  it("没写宽、没写 fit / grow 的列:基础宽 = 列的最小宽(不伸展)", () => {
    const columns = [codeColumn, { title: "备注", dataIndex: "remark", key: "remark" }] as ColumnsType<Row>;
    const sized = listFittedColumns(columns, { code: 100 }, { available: 1000, reserved: 0 }) as MobileColumn<Row>[];
    expect(sized[1]?.width).toBe(Math.max(DEFAULT_MIN_COLUMN_WIDTH, headerMinWidthOf({ title: "备注" }, true)));
  });
});

describe("table.css — 量宽时的强制版式", () => {
  it("量宽类下 fit 格不折行、起始对齐、flex 起始排列(右对齐 / 居中的格不把空白量成前导)", () => {
    const css = readFileSync(join(__dirname, "table.css"), "utf8");
    const rule = css.slice(css.indexOf(".eui-fit-measuring [data-fit-col],"));
    const body = rule.slice(0, rule.indexOf("}"));
    expect(body).toContain("white-space: nowrap !important");
    expect(body).toContain("text-align: start !important");
    expect(body).toContain("justify-content: flex-start !important");
  });
});

describe("SCROLL_FLOOR — 不写宽的 grow 列照样计入列宽之和", () => {
  const name = withEllipsis<Row>({ title: "客户", dataIndex: "name", key: "name" }, { fit: { max: 220 } });
  const amount: MobileColumn<Row> = { title: "金额", dataIndex: "amount", key: "amount", width: 128 };
  const wide = actionsColumn<Row>({ title: "操作" }, { items: () => [{ key: "audit", label: "审核" }], width: "twoPlusMenu", grow: 1 });

  it("scroll.x / 列宽预算 / 虚拟表之和含 grow 列的基础宽,minWidth 不被改写", () => {
    for (const available of [0, 1000]) {
      const sized = listFittedColumns([name, amount, wide] as ColumnsType<Row>, { name: 180 }, { available, reserved: 0 }) as MobileColumn<Row>[];
      expect(sized[2]?.width).toBeUndefined();
      expect(sized[2]?.minWidth).toBeUndefined();
      expect(scrollFloorOf(sized[2] as object)).toBe(wide.width);
      expect(columnWidthSum(sized as never)).toBe(180 + 128 + (wide.width as number));
      expect(virtualWidthSum(sized as never)).toBe(180 + 128 + (wide.width as number));
    }
  });

  it("放不下时 grow 列拿回数字宽,标记去掉", () => {
    const sized = listFittedColumns([name, amount, wide] as ColumnsType<Row>, { name: 180 }, { available: 300, reserved: 0 }) as MobileColumn<Row>[];
    expect(sized[2]?.width).toBe(wide.width);
    expect(scrollFloorOf(sized[2] as object)).toBe(0);
  });
});
