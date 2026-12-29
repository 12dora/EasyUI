// @vitest-environment happy-dom
/**
 * 用户风险:表单 / 页面巡检(列线、控件槽、标签起点控件列、整行开关列表、整页保存、卡套卡、设置页限宽)
 * 要么漏报(手写 1fr 网格、开关槽塌成 18px、一页三个「保存」照样绿),要么对库的正常版式误报。
 * happy-dom 不做布局:`data-rect="左,上,宽,高"`、`data-style`(含 `--form-col` 等自定义属性)与 `data-scroll="scrollWidth,clientWidth"`
 * 给元素喂几何,直接执行 `page.evaluate` 函数验证判定边界;真实浏览器里的数值由陈列站 `alignment-audits` 页与全站巡检负责。
 * 几何:根字号 16px,列最小宽 C = 12rem = 192px,G = 16px,步长 208px(没给解析模板时列宽 = C);手机阈值 30rem = 480px;
 * 标签在左的控件列最小 6.5rem = 104px;开关列表行宽阈值 40rem = 640px。
 */
import { describe, expect, it, vi } from "vitest";

import {
  auditCardNestingInPage,
  auditControlRowsInPage,
  auditFieldRowsInPage,
  auditFieldStartControlsInPage,
  auditFormGridLinesInPage,
  auditSaveButtonsInPage,
  auditSettingsWidthInPage,
  auditToggleListsInPage,
  collectAlignmentViolations,
  type AuditPage,
} from "./index.mjs";
import { mount, rules, runSerialized, useFakeLayout } from "./forms-test-support";

useFakeLayout();

/* ---------- form-grid-lines ---------- */

const GRID_STYLE = '{"display":"grid","--form-col":"12rem","--form-gap":"16px","columnGap":"16px"}';
const grid = (cells: string, opts: { width?: number; style?: string; part?: string } = {}) =>
  `<div data-part="${opts.part ?? "form-grid-body"}" data-style='${opts.style ?? GRID_STYLE}' data-rect="0,0,${opts.width ?? 1000},200">${cells}</div>`;
const cell = (left: number, width: number, attrs = "") => `<div data-part="field" ${attrs} data-rect="${left},0,${width},64"></div>`;

describe("form-grid-lines", () => {
  it("passes cells on column lines spanning 1 / 2 whole columns and a full row", () => {
    // 1 列 192 @0, 2 列 400 @208, 1 列 192 @624, full = 内容宽 1000。
    mount(grid(cell(0, 192) + cell(208, 400) + cell(624, 192) + cell(0, 1000)));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });

  it("flags a cell off the column lines and a cell whose width is not whole columns", () => {
    mount(grid(cell(130, 192)));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
    mount(grid(cell(0, 380)));
    const [violation] = auditFormGridLinesInPage();
    expect(violation?.rule).toBe("form-grid-lines");
    expect(violation?.delta).toBe(20);
  });

  it("flags stretched 1fr tracks (two halves of the row) even though they start on lines", () => {
    mount(grid(cell(0, 492) + cell(508, 492)));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines", "form-grid-lines"]);
  });

  it("measures from the content box (padding and border) and resolves px / rem variables", () => {
    const style = '{"display":"grid","--form-col":"192px","--form-gap":"1rem","paddingLeft":"16px","borderLeftWidth":"1px"}';
    mount(grid(cell(17, 192) + cell(225, 192), { style }));
    expect(auditFormGridLinesInPage()).toEqual([]);
    mount(grid(cell(0, 192), { style }));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
  });

  it("falls back to the computed column gap when --form-gap is not set", () => {
    mount(grid(cell(208, 192), { style: '{"display":"grid","--form-col":"12rem","columnGap":"16px"}' }));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });

  it("reports a grid root without --form-col once (hand-rolled columns)", () => {
    mount(grid(cell(0, 300), { style: '{"display":"grid","columnGap":"16px"}' }));
    const violations = auditFormGridLinesInPage();
    expect(rules(violations)).toEqual(["form-grid-lines"]);
    expect(violations[0]?.detail).toContain("--form-col");
  });

  it("requires every cell to span the whole row below the 30rem phone threshold", () => {
    mount(grid(cell(0, 192), { width: 460 }));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
    mount(grid(cell(0, 460), { width: 460 }));
    expect(auditFormGridLinesInPage()).toEqual([]);
    // 全部列(2 × 192 + 16 = 400)也算整行:auto-fill 网格里 `1 / -1` 就是这么宽。
    mount(grid(cell(0, 400), { width: 460 }));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });

  it("covers ToggleGrid roots and hosts' [data-form-grid] roots; ignores non-grid roots", () => {
    mount(grid(cell(0, 192) + cell(208, 192), { part: "toggle-grid" }));
    expect(auditFormGridLinesInPage()).toEqual([]);
    mount(grid(cell(0, 230), { part: "toggle-grid" }));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
    // ToggleGrid 的根是 @container 包装层(block),网格在它的直接子元素上,变量从根继承。
    const wrapped = (width: number) =>
      `<div data-part="toggle-grid" data-style='{"--form-col":"12rem","--form-gap":"16px"}' data-rect="0,0,1000,100">` +
      `<div data-style='${GRID_STYLE}' data-rect="0,0,1000,100">${cell(0, width)}</div></div>`;
    mount(wrapped(192));
    expect(auditFormGridLinesInPage()).toEqual([]);
    mount(wrapped(230));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
    mount(`<div data-form-grid data-style='${GRID_STYLE}' data-rect="0,0,1000,100">${cell(10, 192)}</div>`);
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
    mount(grid(cell(10, 50), { style: '{"display":"flex","--form-col":"12rem"}' }));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });

  it("looks through display:contents wrappers and skips absolutely positioned children", () => {
    mount(grid(`<div data-style='{"display":"contents"}'>${cell(130, 192)}</div><div data-style='{"position":"absolute"}' data-rect="7,0,9,9"></div>`));
    expect(rules(auditFormGridLinesInPage())).toEqual(["form-grid-lines"]);
  });

  it("honours data-align-ignore on the cell", () => {
    mount(grid(cell(130, 192, 'data-align-ignore="form-grid-lines"')));
    expect(auditFormGridLinesInPage()).toEqual([]);
  });
});

/* ---------- field-row-align ---------- */

const field = (left: number, opts: { top?: number; slot?: number; band?: string; wrap?: boolean } = {}) => {
  const top = opts.top ?? 0;
  const band = opts.band ?? 'data-part="field-label" data-label-band="fixed"';
  const inner =
    `<div data-part="field" data-rect="${left},${top},104,80">` +
    `<div ${band} data-rect="${left},${top},104,24"><label>名称</label></div>` +
    `<div data-part="field-control" data-rect="${left},${top + 32},104,${opts.slot ?? 36}"></div></div>`;
  return opts.wrap ? `<div data-part="form-grid-item">${inner}</div>` : inner;
};

describe("field-row-align", () => {
  it("passes a row whose control slots share top and bottom", () => {
    mount(grid(field(0) + field(120) + field(240, { band: 'data-part="field-label-band" data-label-band="inline"' })));
    expect(auditFieldRowsInPage()).toEqual([]);
  });

  it("flags a collapsed boolean slot (18px) next to a 36px input slot", () => {
    mount(grid(field(0) + field(120, { slot: 18 })));
    const violations = auditFieldRowsInPage();
    expect(rules(violations)).toEqual(["field-row-align"]);
    expect(violations[0]?.detail).toContain("bottom");
    expect(violations[0]?.delta).toBe(18);
  });

  it("groups fields through FormGridItem wrappers but never across rows or grids", () => {
    mount(grid(field(0) + field(120, { slot: 18, wrap: true })));
    expect(rules(auditFieldRowsInPage())).toEqual(["field-row-align"]);
    mount(grid(field(0) + field(0, { top: 100, slot: 18 })));
    expect(auditFieldRowsInPage()).toEqual([]);
    mount(grid(field(0)) + grid(field(120, { slot: 18 })));
    expect(auditFieldRowsInPage()).toEqual([]);
  });

  it("skips screen-reader-only labels", () => {
    mount(grid(field(0) + field(120, { slot: 18, band: 'data-part="field-label" data-label-band="hidden"' })));
    expect(auditFieldRowsInPage()).toEqual([]);
  });
});

describe("field-row-align: empty label band on a row without labels", () => {
  const BAND = 'data-part="field-label-band"';
  /** 库栅格节点(带 `data-form-grid-body`,空带检查只量库栅格)。 */
  const body = (cells: string) => `<div data-part="form-grid-body" data-form-grid-body="" data-style='${GRID_STYLE}' data-rect="0,0,1000,400">${cells}</div>`;

  it("flags a visible empty band whose row has no labeled cell (lone checkbox pushed to its own row)", () => {
    mount(body(field(0) + field(208) + field(0, { top: 100, band: BAND })));
    const violations = auditFieldRowsInPage();
    expect(rules(violations)).toEqual(["field-row-align"]);
    expect(violations[0]?.detail).toContain("no cell on its row shows a label");
    expect(violations[0]?.delta).toBe(24);
  });

  it("passes an empty band beside a labeled cell, and ignores labels of fields nested in a cell", () => {
    mount(body(field(0) + field(208, { band: BAND })));
    expect(auditFieldRowsInPage()).toEqual([]);
    const nested = `<div data-part="field" data-rect="0,100,104,80"><div ${BAND} data-rect="0,100,104,24"></div>` +
      `<div data-part="field-control" data-rect="0,132,104,36">${field(0, { top: 132 })}</div></div>`;
    mount(body(nested + field(208, { top: 100, band: BAND })));
    expect(rules(auditFieldRowsInPage())).toEqual(["field-row-align", "field-row-align"]);
  });

  it("skips hidden (collapsed) bands and grids that are not library grid bodies", () => {
    mount(body(field(0, { band: 'data-part="field-label-band" data-rect="0,0,0,0"' })));
    expect(auditFieldRowsInPage()).toEqual([]);
    mount(grid(field(0, { band: BAND })));
    expect(auditFieldRowsInPage()).toEqual([]);
  });
});

/* ---------- field-start-control ---------- */

/** 标签在左的字段:标签列 128px + 控件列(宽 `slot`),`attrs` 可改 data-label-placement 等。 */
const startField = (slot: number, opts: { scroll?: string; attrs?: string } = {}) =>
  `<div data-part="field" ${opts.attrs ?? 'data-label-placement="start"'} data-rect="0,0,${140 + slot},36">` +
  `<div data-part="field-label" data-rect="0,0,128,36"><label data-rect="0,8,60,20">名称</label></div>` +
  `<div data-part="field-control" ${opts.scroll ? `data-scroll="${opts.scroll}"` : ""} data-rect="140,0,${slot},36"></div></div>`;

describe("field-start-control", () => {
  it("flags a start-label control column narrower than 6.5rem (also inside a 12rem-column grid) and passes one that is wide enough", () => {
    mount(grid(startField(84)));
    const violations = auditFieldStartControlsInPage();
    expect(rules(violations)).toEqual(["field-start-control"]);
    expect(violations[0]?.delta).toBe(20);
    mount(grid(startField(324)));
    expect(auditFieldStartControlsInPage()).toEqual([]);
  });

  it("uses the same 6.5rem outside a grid and flags a control that overflows its column", () => {
    mount(startField(60));
    expect(rules(auditFieldStartControlsInPage())).toEqual(["field-start-control"]);
    mount(startField(200, { scroll: "260,200" }));
    expect(rules(auditFieldStartControlsInPage())).toEqual(["field-start-control"]);
    mount(startField(200, { scroll: "200,200" }));
    expect(auditFieldStartControlsInPage()).toEqual([]);
  });

  it("ignores top-label fields and nested fields' slots; honours data-align-ignore", () => {
    mount(startField(40, { attrs: "" }));
    expect(auditFieldStartControlsInPage()).toEqual([]);
    mount(`<div data-align-ignore="field-start-control">${startField(40)}</div>`);
    expect(auditFieldStartControlsInPage()).toEqual([]);
  });
});

/* ---------- toggle-list-wide ---------- */

const toggleRow = (i: number, opts: { width?: number; extra?: boolean; leading?: boolean } = {}) => {
  const width = opts.width ?? 800;
  const switchLeft = opts.leading ? 0 : width - 32;
  return (
    `<div data-rect="0,${i * 44},${width},44"><span data-rect="${opts.leading ? 40 : 0},${i * 44},200,20">来源 ${i}</span>` +
    (opts.extra ? `<button data-rect="300,${i * 44},60,28">详情</button>` : "") +
    `<button role="switch" aria-checked="true" data-rect="${switchLeft},${i * 44 + 13},32,18"></button></div>`
  );
};
const toggleList = (rows: string[]) => `<div data-rect="0,0,800,400">${rows.join("")}</div>`;

describe("toggle-list-wide", () => {
  it("flags four full-width rows whose only control is a trailing switch", () => {
    mount(toggleList([0, 1, 2, 3].map((i) => toggleRow(i))));
    const violations = auditToggleListsInPage();
    expect(rules(violations)).toEqual(["toggle-list-wide"]);
    expect(violations[0]?.delta).toBe(4);
  });

  it("passes three rows, rows ≤ 40rem, rows with another control, and leading switches", () => {
    mount(toggleList([0, 1, 2].map((i) => toggleRow(i))));
    expect(auditToggleListsInPage()).toEqual([]);
    mount(toggleList([0, 1, 2, 3].map((i) => toggleRow(i, { width: 600 }))));
    expect(auditToggleListsInPage()).toEqual([]);
    mount(toggleList([0, 1, 2, 3].map((i) => toggleRow(i, { extra: i === 0 }))));
    expect(auditToggleListsInPage()).toEqual([]);
    mount(toggleList([0, 1, 2, 3].map((i) => toggleRow(i, { leading: true }))));
    expect(auditToggleListsInPage()).toEqual([]);
  });

  it("ignores table rows and ToggleGrid cells", () => {
    const tr = (i: number) => `<tr data-rect="0,${i * 44},800,44"><td data-rect="0,${i * 44},800,44"><button role="switch" data-rect="760,${i * 44},32,18"></button></td></tr>`;
    mount(`<table><tbody>${[0, 1, 2, 3].map(tr).join("")}</tbody></table>`);
    expect(auditToggleListsInPage()).toEqual([]);
    mount(`<div data-part="toggle-grid">${toggleList([0, 1, 2, 3].map((i) => toggleRow(i)))}</div>`);
    expect(auditToggleListsInPage()).toEqual([]);
  });

  it("does not count a field help trigger as a second control", () => {
    const withHelp = (i: number) =>
      toggleRow(i).replace("</span>", `</span><span data-part="field-help"><button data-rect="210,${i * 44},16,16"></button></span>`);
    mount(toggleList([0, 1, 2, 3].map(withHelp)));
    expect(rules(auditToggleListsInPage())).toEqual(["toggle-list-wide"]);
  });
});

/* ---------- page-save-buttons / card-in-card / settings-width ---------- */

const button = (text: string, attrs = "") => `<button ${attrs} data-rect="0,0,60,36">${text}</button>`;

describe("page-save-buttons", () => {
  it("flags the second Save button of one page", () => {
    mount(`<main data-rect="0,0,1000,800">${button("保存")}${button("保存草稿")}</main>`);
    const violations = auditSaveButtonsInPage();
    expect(rules(violations)).toEqual(["page-save-buttons"]);
    expect(violations[0]?.detail).toContain("保存 / 保存草稿");
  });

  it("counts English names and icon buttons named via aria-label", () => {
    mount(`<main data-rect="0,0,1000,800">${button("Save")}${button("", 'aria-label="Save changes"')}</main>`);
    expect(rules(auditSaveButtonsInPage())).toEqual(["page-save-buttons"]);
  });

  it("passes one Save per page scope, saves inside dialogs, and 「保存的视图」/ Saved views", () => {
    mount(`<main data-rect="0,0,1000,800"><section data-align-scope="page">${button("保存")}</section><section data-align-scope="page">${button("保存")}</section></main>`);
    expect(auditSaveButtonsInPage()).toEqual([]);
    mount(`<main data-rect="0,0,1000,800">${button("保存")}<div role="dialog">${button("保存")}</div></main>`);
    expect(auditSaveButtonsInPage()).toEqual([]);
    mount(`<main data-rect="0,0,1000,800">${button("保存")}${button("保存的视图")}${button("Saved views")}</main>`);
    expect(auditSaveButtonsInPage()).toEqual([]);
  });
});

describe("card-in-card", () => {
  const card = (inner: string, attrs = 'data-part="card" data-surface="card"') => `<div ${attrs} data-rect="0,0,400,300">${inner}</div>`;

  it("flags a framed card or panel inside a card", () => {
    mount(card(card("")));
    expect(rules(auditCardNestingInPage())).toEqual(["card-in-card"]);
    mount(card(card("", 'data-part="panel"')));
    expect(rules(auditCardNestingInPage())).toEqual(["card-in-card"]);
  });

  it("passes insets, unframed (plain) cards and cards inside an overlay opened from a card", () => {
    mount(card('<div data-part="card-inset" data-rect="0,0,100,100"></div>'));
    expect(auditCardNestingInPage()).toEqual([]);
    mount(card(card("", 'data-part="card" data-surface="plain"')));
    expect(auditCardNestingInPage()).toEqual([]);
    mount(card(`<div role="dialog" data-rect="0,0,300,200">${card("")}</div>`));
    expect(auditCardNestingInPage()).toEqual([]);
  });
});

describe("settings-width", () => {
  const settings = (width: number) =>
    `<div data-template="settings" data-rect="0,0,${width + 280},600"><nav data-rect="0,0,256,600"></nav><div data-part="template-body" data-rect="280,0,${width},600"></div></div>`;

  it("flags a settings body wider than 64rem and accepts the cap (nav and full-width header do not count)", () => {
    mount(settings(1100));
    const violations = auditSettingsWidthInPage();
    expect(rules(violations)).toEqual(["settings-width"]);
    expect(violations[0]?.delta).toBe(76);
    mount(settings(1024));
    expect(auditSettingsWidthInPage()).toEqual([]);
  });

  it("skips a template that declares maxWidth=full", () => {
    mount('<div data-template="settings" data-rect="0,0,1600,600"><div data-part="template-body" data-max-width="full" data-rect="0,0,1600,600"></div></div>');
    expect(auditSettingsWidthInPage()).toEqual([]);
  });

  it("takes the cap from options", () => {
    mount(settings(1100));
    expect(auditSettingsWidthInPage({ maxRem: 72 })).toEqual([]);
  });
});

/* ---------- control-height keeps ignoring the switch pill ---------- */

describe("control-height and switches", () => {
  it("never counts a switch as a control in a field-control row", () => {
    mount('<div data-part="field-control" data-rect="0,0,300,36"><input data-rect="0,0,200,36"><button role="switch" data-rect="210,9,32,28"></button></div>');
    expect(auditControlRowsInPage()).toEqual([]);
    mount('<div data-part="field-control" data-rect="0,0,300,36"><input data-rect="0,0,200,36"><button data-rect="210,9,32,28"></button></div>');
    expect(rules(auditControlRowsInPage())).toContain("control-height");
  });
});

/* ---------- wiring ---------- */

describe("collectAlignmentViolations wiring", () => {
  it("installs the form kit and runs the 0.34 audits in core mode", async () => {
    vi.restoreAllMocks();
    const evaluated: string[] = [];
    const page: AuditPage = {
      evaluate: async (fn, arg) => {
        evaluated.push((fn as { name: string }).name);
        return runSerialized(fn, arg);
      },
      waitForFunction: async () => undefined,
      goto: async () => undefined,
      locator: () => {
        throw new Error("unused");
      },
      viewportSize: () => ({ width: 1024, height: 900 }),
      clock: { setFixedTime: async () => undefined },
    };
    await collectAlignmentViolations(page, { audits: "core", settingsMaxRem: 72 });
    expect(evaluated.indexOf("installFormKit")).toBeGreaterThan(evaluated.indexOf("installKit"));
    expect(evaluated).toEqual(
      expect.arrayContaining([
        "auditFormGridLinesInPage",
        "auditFieldRowsInPage",
        "auditRepeatableRowAlignInPage",
        "auditSectionTitleRedundantInPage",
        "auditFieldLabelTruncationInPage",
        "auditFieldLabelUnitsInPage",
        "auditFieldStartControlsInPage",
        "auditToggleListsInPage",
        "auditSaveButtonsInPage",
        "auditCardNestingInPage",
        "auditPageWidthInPage",
      ]),
    );
    // 0.70:settings-width 不再默认跑(由 page-width 取代)。
    expect(evaluated).not.toContain("auditSettingsWidthInPage");
  });
});
