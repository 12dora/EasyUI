// @vitest-environment happy-dom
/**
 * 用户风险:弹性跨度没生效(引擎缺陷 / 没重排)时,上一行的 2 列字段不收窄、下一行孤零零一个字段照样绿;
 * 宿主没给 2 列单值控件声明 minSpan、跨 2 列的短字段没人发现;或者巡检对已收窄 / 放不下 / 区间控件误报。
 * happy-dom 不做布局:`data-rect="左,上,宽,高"`、`data-style` 喂几何。根字号 16px,C = 192px,G = 16px,步长 208px;
 * 网格宽 816px = 4 列;canvas 量字按每字 8px。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { auditFormLoneRowsInPage, noteFormMinSpanInPage, noteFormWideShortInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();
beforeEach(() => {
  const ctx = { font: "", measureText: (text: string) => ({ width: text.length * 8 }) };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
});

const styleOf = (columns: number) =>
  JSON.stringify({ display: "grid", "--form-col": "12rem", "--form-gap": "16px", columnGap: "16px", gridTemplateColumns: Array(columns).fill("192px").join(" ") });
const GRID_STYLE = styleOf(4);
/** 库的栅格节点;`width: 400` = 手机宽度(< 30rem)的 2 列。 */
const grid = (cells: string, opts: { width?: number; attrs?: string } = {}) =>
  `<div data-part="form-grid-body" data-form-grid-body ${opts.attrs ?? ""} data-style='${opts.width === 400 ? styleOf(2) : GRID_STYLE}' data-rect="0,0,${opts.width ?? 816},300">${cells}</div>`;
const input = (left: number, width: number, top: number, value = "", placeholder = "") =>
  `<input value="${value}" placeholder="${placeholder}" data-rect="${left},${top + 24},${width},32" />`;
/** 字段格子:左缘、宽、顶边、跨度、额外属性、控件(缺省一个文字输入)。 */
const cell = (left: number, width: number, top: number, span: string, opts: { attrs?: string; label?: string; control?: string } = {}) =>
  `<div data-part="field" data-form-span="${span}" ${opts.attrs ?? ""} data-rect="${left},${top},${width},64">` +
  `<div data-part="field-label" data-rect="${left},${top},${width},20"><label>${opts.label ?? "字段"}</label></div>` +
  `${opts.control ?? input(left, width, top, "一二三四五六七八九十一二三四五")}</div>`;
const wide = (attrs = "", label = "客户") => cell(0, 400, 0, "2", { attrs, label });
const rowOfOnes = cell(416, 192, 0, "1") + cell(624, 192, 0, "1");
const lone = (span = "1", width = 192) => cell(0, width, 100, span, { label: "业务类型" });

describe("form-lone-row", () => {
  it("flags a lone field that fits the row above once its span-2 minSpan cell shrinks", () => {
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes + lone()));
    const violations = auditFormLoneRowsInPage();
    expect(rules(violations)).toEqual(["form-lone-row"]);
    expect(violations[0]?.detail).toContain('"业务类型"');
    expect(violations[0]?.detail).toContain("0 free + 1 from data-form-span-min");
  });

  it("flags a cell marked shrunk that still spans 2 columns (shrink class missing or overridden)", () => {
    mount(grid(wide('data-form-span-min="1" data-form-span-shrunk') + rowOfOnes + lone()));
    const violations = auditFormLoneRowsInPage();
    expect(rules(violations)).toEqual(["form-lone-row", "form-lone-row"]);
    expect(violations[0]?.detail).toContain("marked data-form-span-shrunk but spans 2 columns");
  });

  it("flags a lone field that already fits the free columns (missing re-plan)", () => {
    mount(grid(wide() + cell(416, 192, 0, "1") + lone()));
    expect(rules(auditFormLoneRowsInPage())).toEqual(["form-lone-row"]);
  });

  it("passes when the shrink cannot make room, the next row has ≥ 2 fields, there is no next row, or the cell already shrank", () => {
    // 孤字段跨 2 列,只能让出 1 列。
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes + lone("2", 400)));
    expect(auditFormLoneRowsInPage()).toEqual([]);
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes + lone() + cell(208, 192, 100, "1")));
    expect(auditFormLoneRowsInPage()).toEqual([]);
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes));
    expect(auditFormLoneRowsInPage()).toEqual([]);
    // 引擎已收窄并收上来:一行四个 1 列。
    mount(grid(cell(0, 192, 0, "2", { attrs: 'data-form-span-min="1" data-form-span-shrunk' }) + cell(208, 192, 0, "1") + rowOfOnes));
    expect(auditFormLoneRowsInPage()).toEqual([]);
    // 下一行是整行项。
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes + cell(0, 816, 100, "full")));
    expect(auditFormLoneRowsInPage()).toEqual([]);
  });

  it("without minSpan it is no violation (the engine may not shrink it); phone / 1-column grids, host grids and data-align-ignore are skipped", () => {
    mount(grid(wide() + rowOfOnes + lone()));
    expect(auditFormLoneRowsInPage()).toEqual([]);
    mount(grid(cell(0, 400, 0, "1") + cell(0, 400, 100, "1"), { width: 400 }));
    expect(auditFormLoneRowsInPage()).toEqual([]);
    mount(`<div data-form-grid data-style='${GRID_STYLE}' data-rect="0,0,816,300">${cell(0, 192, 0, "1") + cell(0, 192, 100, "1")}</div>`);
    expect(auditFormLoneRowsInPage()).toEqual([]);
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes + lone(), { attrs: 'data-align-ignore="form-lone-row"' }));
    expect(auditFormLoneRowsInPage()).toEqual([]);
  });
});

describe("form-min-span (note)", () => {
  it("hints a span-2 plain input / select without minSpan whose shrink would pull the lone field up", () => {
    mount(grid(wide() + rowOfOnes + lone()));
    const notes = noteFormMinSpanInPage();
    expect(rules(notes)).toEqual(["form-min-span"]);
    expect(notes[0]?.detail).toContain('"客户"');
    expect(notes[0]?.geometry).toEqual({ columns: 4, free: 0, loneSpan: 1, candidates: 1 });
    expect(JSON.parse(JSON.stringify(notes))).toEqual(notes);
    const select = `<div class="ant-select ant-select-single" data-rect="0,24,400,32"><div class="ant-select-content" data-rect="8,24,380,32"></div></div>`;
    mount(grid(cell(0, 400, 0, "2", { control: select }) + rowOfOnes + lone()));
    expect(rules(noteFormMinSpanInPage())).toEqual(["form-min-span"]);
  });

  it("does not hint range / date-time pickers, tag inputs, composite groups, cells that declare minSpan, or rows that cannot fit anyway", () => {
    const range = `<div class="ant-picker ant-picker-range" data-rect="0,24,400,32"><input data-rect="8,24,180,32" /><input data-rect="200,24,180,32" /></div>`;
    const tags = `<div class="ant-select ant-select-multiple" data-rect="0,24,400,32"></div>`;
    const group = input(0, 190, 0) + input(210, 190, 0);
    for (const control of [range, tags, group]) {
      mount(grid(cell(0, 400, 0, "2", { control }) + rowOfOnes + lone()));
      expect(noteFormMinSpanInPage(), control).toEqual([]);
    }
    mount(grid(wide('data-form-span-min="1"') + rowOfOnes + lone()));
    expect(noteFormMinSpanInPage()).toEqual([]);
    mount(grid(wide() + rowOfOnes + lone("2", 400)));
    expect(noteFormMinSpanInPage()).toEqual([]);
  });
});

describe("form-wide-short (note)", () => {
  it("lists a span-2 / full single-line field whose longest text needs < half a column", () => {
    const short = (span: string, width: number) => cell(0, width, 0, span, { label: "编号", control: input(0, width, 0, "A1", "编号") });
    mount(grid(short("2", 400)));
    const notes = noteFormWideShortInPage();
    expect(rules(notes)).toEqual(["form-wide-short"]);
    expect(notes[0]?.detail).toContain('"编号"');
    expect(notes[0]?.geometry).toMatchObject({ columns: 2, column: 192, text: 16 });
    mount(grid(short("full", 816)));
    expect(rules(noteFormWideShortInPage())).toEqual(["form-wide-short"]);
  });

  it("skips long text (value or placeholder), span-1 / shrunk cells, textareas, groups and repeatable rows", () => {
    mount(grid(cell(0, 400, 0, "2", { control: input(0, 400, 0, "A1", "请输入完整的统一社会信用代码") })));
    expect(noteFormWideShortInPage()).toEqual([]);
    mount(grid(cell(0, 192, 0, "1", { control: input(0, 192, 0, "A1") })));
    expect(noteFormWideShortInPage()).toEqual([]);
    mount(grid(cell(0, 192, 0, "2", { attrs: 'data-form-span-min="1" data-form-span-shrunk', control: input(0, 192, 0, "A1") })));
    expect(noteFormWideShortInPage()).toEqual([]);
    mount(grid(cell(0, 816, 0, "full", { control: `<textarea data-rect="0,24,816,64"></textarea>` })));
    expect(noteFormWideShortInPage()).toEqual([]);
    mount(grid(cell(0, 400, 0, "2", { control: input(0, 190, 0, "A") + input(210, 190, 0, "B") })));
    expect(noteFormWideShortInPage()).toEqual([]);
    mount(grid(cell(0, 816, 0, "full", { control: `<div data-part="repeatable-rows" data-rect="0,24,816,64">${input(0, 100, 0, "A")}</div>` })));
    expect(noteFormWideShortInPage()).toEqual([]);
  });
});
