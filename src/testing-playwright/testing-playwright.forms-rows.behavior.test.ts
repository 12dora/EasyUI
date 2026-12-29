// @vitest-environment happy-dom
/**
 * 用户风险(0.39):明细行里一列输入框比旁边低一截(空标签带、无标签列没垫标签)照样绿;分组标题重复唯一字段的标签或抽屉标题;
 * 等宽列栅格(0.44)上 `form-grid-lines` 对库的正常版式误报,放过宿主改写的 `repeat(2, 1fr)`,或放过被拉长过跨度的字段。
 * happy-dom 不做布局:`data-rect="左,上,宽,高"`、`data-style` 喂几何。根字号 16px,C = 192px,G = 16px。
 */
import { describe, expect, it } from "vitest";

import { auditFormGridLinesInPage, auditRepeatableRowAlignInPage, auditSectionTitleRedundantInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();

/* ---------- repeatable-row-align ---------- */

/** 一个格子:左缘、顶边、控件顶边(格子内控件的 data-rect)。 */
const rowCell = (left: number, top: number, controlTop: number, extra = "") =>
  `<div data-part="repeatable-rows-cell" ${extra} data-rect="${left},${top},200,60"><input data-rect="${left},${controlTop},200,32" /></div>`;
const fields = (cells: string, attrs = "") => `<div data-part="repeatable-rows-fields" ${attrs} data-rect="0,0,620,80">${cells}</div>`;

describe("repeatable-row-align", () => {
  it("passes a row whose controls share one top edge (hint / error below a control does not count)", () => {
    mount(fields(rowCell(0, 0, 20) + rowCell(210, 0, 20) + rowCell(420, 0, 20.5)));
    expect(auditRepeatableRowAlignInPage()).toEqual([]);
  });

  it("flags a control pushed down by an empty label band next to bare controls", () => {
    mount(fields(rowCell(0, 0, 20) + rowCell(210, 0, 52) + rowCell(420, 0, 20)));
    const violations = auditRepeatableRowAlignInPage();
    expect(rules(violations)).toEqual(["repeatable-row-align"]);
    expect(violations[0]?.delta).toBe(32);
  });

  it("measures the outermost antd shell, skips empty cells and never compares stacked (single-column) cells", () => {
    const shell = `<div data-part="repeatable-rows-cell" data-rect="210,0,200,60"><span class="ant-select" data-rect="210,20,200,32"><input data-rect="220,24,180,24" /></span></div>`;
    mount(fields(rowCell(0, 0, 20) + shell + `<div data-part="repeatable-rows-cell" data-empty="true" data-rect="420,0,200,60"></div>`));
    expect(auditRepeatableRowAlignInPage()).toEqual([]);
    // 叠成单列:每格顶边不同 = 各自一行。
    mount(fields(rowCell(0, 0, 20) + rowCell(0, 70, 110)));
    expect(auditRepeatableRowAlignInPage()).toEqual([]);
  });

  it("plain mode (no columnLabels): a bare input that IS the cell is measured against a wrapped control pushed down by an empty band", () => {
    const bare = `<input data-rect="0,0,200,32" />`;
    const pushed = `<div data-part="field" data-rect="210,0,200,64"><div data-part="field-label-band" data-rect="210,0,200,24"></div><div data-part="field-control" data-rect="210,32,200,32"><input data-rect="210,32,200,32" /></div></div>`;
    mount(fields(bare + pushed));
    const violations = auditRepeatableRowAlignInPage();
    expect(rules(violations)).toEqual(["repeatable-row-align"]);
    expect(violations[0]?.delta).toBe(32);
    // 同样的裸控件 + 不留带的 Field:同一条顶边。
    mount(fields(bare + `<div data-part="field" data-rect="210,0,200,32"><div data-part="field-control" data-rect="210,0,200,32"><input data-rect="210,0,200,32" /></div></div>`));
    expect(auditRepeatableRowAlignInPage()).toEqual([]);
  });

  it("plain mode: an antd shell that IS the cell is measured by its outer root, not the inner input", () => {
    const shell = `<span class="ant-input-affix-wrapper" data-rect="210,0,200,32"><input data-rect="222,6,160,20" /></span>`;
    mount(fields(`<input data-rect="0,0,200,32" />` + shell));
    expect(auditRepeatableRowAlignInPage()).toEqual([]);
  });

  it("honours data-align-ignore", () => {
    mount(fields(rowCell(0, 0, 20) + rowCell(210, 0, 52, 'data-align-ignore="repeatable-row-align"')));
    expect(auditRepeatableRowAlignInPage()).toEqual([]);
  });
});

/* ---------- section-title-redundant ---------- */

const field = (label: string, top = 60) =>
  `<div data-part="field" data-rect="0,${top},400,56"><div data-part="field-label" data-rect="0,${top},400,24"><label><span data-part="required-mark">*</span>${label}</label></div></div>`;
const section = (title: string, body: string) =>
  `<section data-part="form-section" data-rect="0,0,400,200"><header><h3 data-rect="0,0,400,24">${title}</h3></header>${body}</section>`;

describe("section-title-redundant", () => {
  it("flags a section whose title repeats its only field's label (required mark ignored)", () => {
    mount(section("备注", field("备注")));
    const violations = auditSectionTitleRedundantInPage();
    expect(rules(violations)).toEqual(["section-title-redundant"]);
    expect(violations[0]?.detail).toContain("only field");
  });

  it("flags a section titled like the dialog it sits in", () => {
    mount(`<div role="dialog" aria-labelledby="t" data-rect="0,0,500,600"><h2 id="t">新建询盘</h2>${section("新建询盘", field("客户") + field("来源", 120))}</div>`);
    expect(rules(auditSectionTitleRedundantInPage())).toEqual(["section-title-redundant"]);
  });

  it("passes a section with several fields, a different title, or no title", () => {
    mount(section("客户", field("客户") + field("联系人", 120)));
    expect(auditSectionTitleRedundantInPage()).toEqual([]);
    mount(section("开票资料", field("税号")));
    expect(auditSectionTitleRedundantInPage()).toEqual([]);
    mount(`<section data-part="form-section" data-rect="0,0,400,200">${field("备注")}</section>`);
    expect(auditSectionTitleRedundantInPage()).toEqual([]);
  });
});

/* ---------- 等宽列的表单栅格 ---------- */

/**
 * 库的表单栅格节点:`data-form-grid-body` + 解析后的模板(n 列等宽)。C = 12rem = 192px,G = 16px。
 * 宽 912(2xl 抽屉正文)= 4 列,每列 (912 − 48) / 4 = 216,列线 0 / 232 / 464 / 696,跨 2 列 = 2·216 + 16 = 448。
 */
const stretched = (cells: string, template: string, width = 912) =>
  `<div data-part="form-section-grid-body" data-form-grid-body="" data-style='{"display":"grid","--form-col":"12rem","--form-gap":"16px","columnGap":"16px","gridTemplateColumns":"${template}"}' data-rect="0,0,${width},200">${cells}</div>`;
const gridCell = (left: number, width: number, top = 0, span = "") => `<div data-part="field" ${span ? `data-form-span="${span}"` : ""} data-rect="${left},${top},${width},64"></div>`;
const FOUR = "216px 216px 216px 216px";

describe("form-grid-lines on equal columns", () => {
  it("passes 客户(2) + 收货地点(1) + 发货公司(1) on one row, a short row with empty columns left, and a full row", () => {
    const row1 = gridCell(0, 448, 0, "2") + gridCell(464, 216, 0, "1") + gridCell(696, 216, 0, "1");
    // 第二行:审批类型(2) + 发货公司(1),行尾一列留空(不拉长)。
    const row2 = gridCell(0, 448, 80, "2") + gridCell(464, 216, 80, "1");
    mount(stretched(row1 + row2 + gridCell(0, 912, 160, "full"), FOUR));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });

  it("flags a template that does not follow the column minimum (two 1fr halves where C gives 4 columns)", () => {
    mount(stretched(gridCell(0, 448) + gridCell(464, 448), "448px 448px"));
    const violations = auditFormGridLinesInPage();
    expect(rules(violations)).toEqual(["form-grid-lines"]);
    expect(violations[0]?.detail).toContain("gives 4");
  });

  it("flags a cell off the column lines", () => {
    mount(stretched(gridCell(0, 216, 0, "1") + gridCell(232, 448, 0, "2"), FOUR));
    expect(auditFormGridLinesInPage()).toEqual([]);
    mount(stretched(gridCell(0, 216, 0, "1") + gridCell(220, 448, 0, "2"), FOUR));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
  });

  it("flags a cell that stretches past its declared span (a span-1 field grown to 2 columns); host cells without data-form-span are not checked", () => {
    mount(stretched(gridCell(0, 448, 0, "1") + gridCell(464, 448), FOUR));
    const violations = auditFormGridLinesInPage();
    expect(rules(violations)).toEqual(["form-grid-lines"]);
    expect(violations[0]?.detail).toContain("declares span 1 but spans 2");
  });

  it("span 2 in a two-column grid is the whole row", () => {
    // 宽 500:floor(516 / 208) = 2 列,每列 242。
    mount(stretched(gridCell(0, 500, 0, "2") + gridCell(0, 242, 80, "1") + gridCell(258, 242, 80, "1"), "242px 242px", 500));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });
});
