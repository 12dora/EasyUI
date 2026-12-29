// @vitest-environment happy-dom
/**
 * 用户风险:新增的几何不变量(控件行 / 字段标签 / 徽标 / 指标卡 / 列表表面 / 页头间距 / 列缝)在宿主页面里要么漏报(假绿)、
 * 要么对正常版式误报(假红)。happy-dom 不做布局,这里用 `data-rect="左,上,宽,高"` 与 `data-style` 给每个元素喂几何,
 * 直接在 happy-dom 里执行 `page.evaluate` 函数,验证每条规则的判定边界;真实浏览器里的数值由陈列站的 Playwright 巡检负责。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  auditBadgesInPage,
  auditButtonIconsInPage,
  auditControlRowsInPage,
  auditFieldLabelsInPage,
  auditGuttersInPage,
  auditHeaderGapsInPage,
  auditListSurfacesInPage,
  auditStatCardsInPage,
  auditOverflowXInPage,
  auditTopbarBarsInPage,
  auditTopbarSlotsInPage,
  TOPBAR_BARS,
  installControlKit,
  installKit,
  type AlignKitWindow,
} from "./index.mjs";

const STYLE_DEFAULTS = { visibility: "visible", display: "block", position: "static", flexDirection: "row", rowGap: "normal", columnGap: "normal", lineHeight: "20px", borderTopLeftRadius: "2px", fontSize: "13px", borderLeftWidth: "0px" };

function rectOf(el: Element) {
  const [left = 0, top = 0, width = 0, height = 0] = (el.getAttribute("data-rect") ?? "").split(",").map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

function styleOf(el: Element): Record<string, unknown> {
  const own = el.getAttribute("data-style");
  const style: Record<string, string> = { ...STYLE_DEFAULTS, ...(own ? (JSON.parse(own) as Record<string, string>) : {}) };
  // 自定义属性(`--ui-gap-lg` 等)经 getPropertyValue 读,没给时同浏览器返回空串。
  return { ...style, getPropertyValue: (name: string) => style[name] ?? "" };
}

/** 用元素上的 data-rect / data-style 代替真实布局。 */
function installFakeLayout() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rectOf(this);
  });
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => styleOf(el) as unknown as CSSStyleDeclaration);
}

function mount(html: string) {
  document.body.innerHTML = html;
  installKit(1);
  installControlKit();
}

beforeEach(installFakeLayout);

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
  vi.restoreAllMocks();
});

const rules = (violations: Array<{ rule: string }>) => violations.map((v) => v.rule);

describe("control rows", () => {
  const bar = (heights: number[]) =>
    `<div data-part="filter-controls" data-rect="0,0,600,40">${heights.map((h, i) => `<input data-size="${h === 24 ? "sm" : "md"}" data-rect="${i * 100},0,90,${h}">`).join("")}</div>`;

  it("flags a filter bar that mixes 24px and 32px controls", () => {
    mount(bar([24, 32]));
    const violations = auditControlRowsInPage();
    expect(rules(violations)).toContain("control-height");
    expect(violations.find((v) => v.rule === "control-height")?.delta).toBe(8);
  });

  it("passes a row whose controls share one height, and skips xs buttons and sub-24px widgets", () => {
    mount(
      `${bar([24, 24])}<div data-part="card-action" data-rect="0,50,200,32"><button data-rect="0,50,60,32"></button>` +
        '<button data-size="xs" data-rect="70,54,24,24"></button><button data-rect="100,56,20,20"></button></div>',
    );
    expect(auditControlRowsInPage()).toEqual([]);
  });

  it("compares a 24px button that is not xs against its row", () => {
    mount('<div data-part="card-action" data-rect="0,0,200,32"><button data-rect="0,0,60,32"></button><button data-rect="70,4,60,24"></button></div>');
    expect(rules(auditControlRowsInPage())).toContain("control-height");
  });

  it("flags a native control whose box does not match its declared size tier", () => {
    mount('<input data-size="md" data-rect="0,0,100,24">');
    expect(rules(auditControlRowsInPage())).toEqual(["control-size-tier"]);
  });

  /** 并入筛选折叠区的一行 sm 控件:原生下拉 + antd 日期选择器(字号在内部 input 上)。 */
  const mixedFonts = (native: number, antd: number) =>
    '<div data-part="filter-controls" data-rect="0,0,400,24">' +
    `<select data-size="sm" data-rect="0,0,120,24" data-style='{"fontSize":"${native}px"}'></select>` +
    `<div class="ant-picker" data-rect="130,0,120,24"><input data-rect="138,1,100,22" data-style='{"fontSize":"${antd}px"}'></div></div>`;
  const pointer = (coarse: boolean) =>
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: coarse && query === "(pointer: coarse)", media: query }) as MediaQueryList);

  it("flags a native select whose font differs from the antd control of the same tier", () => {
    pointer(false);
    mount(mixedFonts(16, 14));
    const violations = auditControlRowsInPage();
    expect(rules(violations)).toEqual(["control-font-size"]);
    expect(violations[0]?.detail).toBe("font-size 16.0 vs 14.0");
    mount(mixedFonts(14, 14));
    expect(auditControlRowsInPage()).toEqual([]);
  });

  it("on a coarse pointer requires 16px text controls (iOS focus zoom), not just one size per row", () => {
    pointer(true);
    mount(mixedFonts(16, 16));
    expect(auditControlRowsInPage()).toEqual([]);
    mount(mixedFonts(14, 14));
    const violations = auditControlRowsInPage();
    expect(rules(violations)).toEqual(["control-font-size", "control-font-size"]);
    expect(violations[0]?.detail).toBe("font-size 14.0 < 16 on coarse pointer");
  });

  /** 带计数的 antd TextArea:外壳 span 是 14px,文字在内部 textarea 上。 */
  const countedTextarea = (font: number) =>
    `<div data-part="field-control" data-rect="0,0,300,80"><span class="ant-input-affix-wrapper" data-rect="0,0,300,80" data-style='{"fontSize":"14px"}'>` +
    `<textarea class="ant-input" data-rect="1,1,298,78" data-style='{"fontSize":"${font}px"}'></textarea><span class="ant-input-data-count">0</span></span></div>`;

  it("on a coarse pointer measures a counted textarea by its textarea, not the affix wrapper", () => {
    pointer(true);
    mount(countedTextarea(16));
    expect(auditControlRowsInPage()).toEqual([]);
    mount(countedTextarea(14));
    expect(rules(auditControlRowsInPage())).toEqual(["control-font-size"]);
  });

  it("takes extra row selectors from the host", () => {
    mount('<div class="host-row" data-rect="0,0,300,40"><button data-rect="0,0,60,24"></button><button data-rect="70,0,60,32"></button></div>');
    expect(auditControlRowsInPage()).toEqual([]);
    expect(rules(auditControlRowsInPage({ rows: [".host-row"] }))).toContain("control-height");
  });
});

describe("field labels", () => {
  const field = (labelTop: number) =>
    `<div data-part="field" data-label-placement="start" data-rect="0,0,400,40">` +
    `<div data-part="field-label" data-rect="0,0,96,36"><label data-rect="0,${labelTop},60,20">名称</label></div>` +
    `<div data-part="field-control" data-rect="108,0,280,36"><input data-rect="108,0,280,36"></div></div>`;

  it("passes when the label text is centred on the control and flags it when it drifts", () => {
    mount(field(8));
    expect(auditFieldLabelsInPage()).toEqual([]);
    mount(field(0));
    expect(rules(auditFieldLabelsInPage())).toEqual(["field-label-centre"]);
  });

  it("ignores a stacked label (above the control) and a multi-line label", () => {
    mount(
      '<div data-part="field" data-label-placement="start" data-rect="0,0,400,70"><div data-part="field-label"><label data-rect="0,0,60,20">名称</label></div>' +
        '<div data-part="field-control" data-rect="0,30,280,36"><input data-rect="0,30,280,36"></div></div>',
    );
    expect(auditFieldLabelsInPage()).toEqual([]);
  });

  /** 顶部标签字段:标签带 24px(可带说明按钮)+ 4px + 控件槽。 */
  const topField = (left: number, opts: { help?: boolean; controlTop?: number } = {}) =>
    `<div data-part="field" data-rect="${left},0,120,60">` +
    `<div data-part="field-label" data-label-band="fixed" data-rect="${left},0,120,24"><label data-rect="${left},2,40,20">名称</label>` +
    (opts.help ? `<button data-rect="${left + 44},0,24,24"></button>` : "") +
    `</div><div data-part="field-control" data-rect="${left},28,120,32"><input data-rect="${left},${opts.controlTop ?? 28},120,32"></div></div>`;

  it("compares top-label controls inside the control slot, not a help button in the label band", () => {
    mount(`<div data-rect="0,0,400,60">${topField(0) + topField(130, { help: true })}</div>`);
    expect(auditFieldLabelsInPage()).toEqual([]);
    mount(`<div data-rect="0,0,400,60">${topField(0) + topField(130, { help: true, controlTop: 36 })}</div>`);
    const violations = auditFieldLabelsInPage();
    expect(rules(violations)).toEqual(["field-control-top"]);
    expect(violations[0]?.delta).toBe(8);
  });

  it("does not treat the ? help button of a checkbox row as the field's control", () => {
    const checkboxField =
      `<div data-part="field" data-rect="130,0,120,60"><div data-part="field-label" data-label-band="fixed" data-rect="130,0,120,24"></div>` +
      `<div data-part="field-control" data-rect="130,28,120,32"><span data-part="checkbox" data-rect="130,32,120,24">` +
      `<label data-rect="130,32,80,24">计提金额</label><button data-rect="214,32,24,24"></button></span></div></div>`;
    mount(`<div data-rect="0,0,400,60">${topField(0) + checkboxField}</div>`);
    expect(auditFieldLabelsInPage()).toEqual([]);
  });
});

describe("button icons", () => {
  const button = (height: number, icon: number) =>
    `<button data-part="button" data-rect="0,0,80,${height}"><svg data-rect="8,8,${icon},${icon}"></svg>保存</button>`;

  it("expects 16px icons in 32px buttons, 20px in 40px and 14px in 24px buttons", () => {
    mount(button(32, 16) + button(24, 14) + button(40, 20));
    expect(auditButtonIconsInPage()).toEqual([]);
    mount(button(32, 14));
    expect(rules(auditButtonIconsInPage())).toEqual(["button-icon-size"]);
  });

  it("ignores host-drawn icon buttons that are not EasyUI Buttons", () => {
    mount('<button data-test-id="host-nav" data-rect="0,0,36,36"><svg data-rect="8,8,20,20"></svg></button>');
    expect(auditButtonIconsInPage()).toEqual([]);
  });
});

describe("badges", () => {
  it("flags a badge taller than the text line it sits in and passes a 20px one (ignoring StatusBadge kind=none plain text)", () => {
    const cell = (h: number, kind = "pending") =>
      `<table><tbody><tr><td data-rect="0,0,100,40"><span data-part="status-badge" data-kind="${kind}" data-rect="0,10,60,${h}">审批中</span></td></tr></tbody></table>`;
    expect((mount(cell(22)), rules(auditBadgesInPage()))).toEqual(["badge-row-height"]);
    expect((mount(cell(20)), auditBadgesInPage())).toEqual([]);
    expect((mount(cell(24, "none")), auditBadgesInPage())).toEqual([]);
  });

  it("allows a 20px badge in a caption-sized (16px) row and measures a lone badge slot against its title row", () => {
    const row = (h: number) => `<p data-style='{"lineHeight":"16px"}' data-rect="0,0,200,16"><span data-part="badge" data-rect="0,0,60,${h}">草稿</span></p>`;
    expect((mount(row(20)), auditBadgesInPage())).toEqual([]);
    expect((mount(row(24)), rules(auditBadgesInPage()))).toEqual(["badge-row-height"]);
    mount('<div data-style=\'{"display":"flex"}\' data-rect="0,0,300,28"><h1 data-rect="0,0,100,28">标题</h1><div data-style=\'{"display":"inline-flex"}\' data-rect="110,4,60,20"><span data-part="badge" data-rect="110,4,60,20">草稿</span></div></div>');
    expect(auditBadgesInPage()).toEqual([]);
  });
});

describe("topbar slots", () => {
  const opts = { bars: TOPBAR_BARS };
  it("measures overflow from element rectangles, not scrollWidth (touch hit-area pseudo-elements)", () => {
    const bar = (childWidth: number) =>
      `<header data-part="topbar" data-test-id="bar" data-rect="0,0,400,48"><div data-test-id="bar-actions" data-rect="0,0,200,48"><button data-rect="100,8,${childWidth},32"></button></div></header>`;
    mount(bar(100));
    Object.defineProperty(document.querySelector('[data-test-id="bar-actions"]'), "scrollWidth", { value: 264 });
    expect(auditTopbarSlotsInPage(opts)).toEqual([]);
    mount(bar(140));
    expect(rules(auditTopbarSlotsInPage(opts))).toEqual(["topbar-overflow"]);
  });

  it("finds the slots of a library Topbar without testId via data-part", () => {
    mount('<header data-part="topbar" data-rect="0,0,400,48"><div data-part="topbar-actions" data-rect="0,0,200,48"><button data-rect="100,8,140,32"></button></div></header>');
    expect(rules(auditTopbarSlotsInPage(opts))).toEqual(["topbar-overflow"]);
  });

  it("ignores slots of a page header that merely carries data-test-id", () => {
    mount('<header data-part="page-header" data-test-id="bar" data-rect="0,0,400,48"><div data-test-id="bar-actions" data-rect="0,0,200,48"><button data-rect="100,8,140,32"></button></div></header>');
    expect(auditTopbarSlotsInPage(opts)).toEqual([]);
  });
});

describe("topbar bars selector", () => {
  const opts = { bars: TOPBAR_BARS };
  const wide = (attrs: string) => {
    mount(`<header ${attrs} data-rect="0,0,500,48"></header>`);
    Object.defineProperty(document.documentElement, "clientWidth", { value: 390, configurable: true });
  };

  it("treats a library Topbar without testId as a topbar", () => {
    wide('data-part="topbar"');
    expect(rules(auditTopbarBarsInPage(opts))).toEqual(["topbar-overflow"]);
  });

  it("treats a host bar opted in with data-align-role=topbar as a topbar", () => {
    wide('data-align-role="topbar" data-test-id="take-header"');
    expect(rules(auditTopbarBarsInPage(opts))).toEqual(["topbar-overflow"]);
  });

  it("does not treat a page / detail header with data-test-id as a topbar", () => {
    wide('data-part="page-header" data-test-id="detail-header"');
    expect(auditTopbarBarsInPage(opts)).toEqual([]);
    wide('data-test-id="detail-header"');
    expect(auditTopbarBarsInPage(opts)).toEqual([]);
  });

  it("inlines the same default selector as TOPBAR_BARS in every topbar audit", () => {
    for (const fn of [auditOverflowXInPage, auditTopbarBarsInPage, auditTopbarSlotsInPage]) {
      expect(fn.toString()).toContain(`opts?.bars ?? '${TOPBAR_BARS}'`);
    }
    wide('data-part="topbar"');
    expect(rules(auditTopbarBarsInPage())).toEqual(["topbar-overflow"]);
  });
});

describe("data-align-ignore", () => {
  const opts = { bars: TOPBAR_BARS };
  /** 一个越出 390 视口的顶栏:同时触发 overflow-x(舞台后代)与 topbar-overflow。 */
  const page = (ignore: string, onAncestor = false) => {
    const attr = ignore ? ` data-align-ignore="${ignore}"` : "";
    const bar = `<header data-part="topbar"${onAncestor ? "" : attr} data-rect="0,0,500,48"></header>`;
    mount(`<div data-gallery-page data-rect="0,0,390,600"${onAncestor ? attr : ""}>${bar}</div>`);
    Object.defineProperty(document.documentElement, "clientWidth", { value: 390, configurable: true });
    return [...auditOverflowXInPage(opts), ...auditTopbarBarsInPage(opts)];
  };

  it("reports both rules without the attribute", () => {
    expect(new Set(rules(page("")))).toEqual(new Set(["overflow-x", "topbar-overflow"]));
  });

  it("drops only the listed rule", () => {
    expect(new Set(rules(page("overflow-x")))).toEqual(new Set(["topbar-overflow"]));
  });

  it("drops every rule with *", () => {
    expect(page("*")).toEqual([]);
  });

  it("inherits from an ancestor and accepts several space-separated rules", () => {
    expect(page("topbar-overflow  overflow-x", true)).toEqual([]);
    expect(new Set(rules(page("topbar-overflow", true)))).toEqual(new Set(["overflow-x"]));
  });

  it("also exempts structural violations reported via kit.report", () => {
    mount('<div data-align-ignore="card-child-indent"><div data-child="true" data-rect="0,0,10,10"></div></div>');
    const kit = (window as AlignKitWindow).__easyAlignKit;
    const out: Parameters<NonNullable<typeof kit>["report"]>[0] = [];
    const el = document.querySelector('[data-child="true"]') as Element;
    kit?.report(out, { rule: "card-child-indent", el, delta: 1, detail: "x" });
    kit?.report(out, { rule: "other", el, delta: 1, detail: "x" });
    expect(rules(out)).toEqual(["other"]);
  });
});

describe("stat cards", () => {
  const layer = (h: number) =>
    `<div data-part="stat-card" data-tone="default"><div data-part="label" data-rect="0,0,100,28"></div><div data-part="value" data-rect="0,36,100,${h}"></div></div>`;

  it("requires every value layer (loading placeholder included) to share one height", () => {
    mount(layer(32) + layer(32));
    expect(auditStatCardsInPage()).toEqual([]);
    mount(layer(32) + layer(30));
    expect(rules(auditStatCardsInPage())).toEqual(["stat-value-height"]);
  });

  it("ignores label + value pairs outside a StatCard (ProgressBar header inside a toned Card)", () => {
    const progressInCard = (h: number) =>
      `<div data-part="card" data-tone="default"><div data-part="progress"><div data-part="header">` +
      `<span data-part="label" data-rect="0,0,100,20"></span><span data-part="value" data-rect="0,0,40,${h}"></span></div></div></div>`;
    mount(layer(32) + progressInCard(20) + progressInCard(18));
    expect(auditStatCardsInPage()).toEqual([]);
  });
});

describe("list surfaces", () => {
  const card = (surface: string, inner: string) => `<div data-part="card" data-phone-surface="plain" data-surface="${surface}" data-rect="0,0,400,300">${inner}</div>`;

  it("flags cards mode inside a framed card and a table on an unframed surface", () => {
    mount(card("card", '<div data-part="cards-body" data-rect="0,0,100,100"></div>'));
    expect(auditListSurfacesInPage().map((v) => v.detail)).toEqual(["cards mode inside a framed card (cards-in-card)"]);
    mount(card("plain", '<div class="eui-table" data-rect="0,0,100,100"></div>'));
    expect(auditListSurfacesInPage().map((v) => v.detail)).toEqual(["table mode on an unframed surface"]);
    mount(card("card", '<div class="eui-table" data-rect="0,0,100,100"></div>') + card("plain", '<div data-part="cards-body" data-rect="0,0,100,100"></div>'));
    expect(auditListSurfacesInPage()).toEqual([]);
  });

  const surface = (flush: boolean, tableLeft: number) =>
    `<div data-part="template-surface" data-rect="0,0,400,300"><div data-part="card" data-surface="card" ${flush ? 'data-flush="true"' : ""} data-style='{"borderLeftWidth":"1px"}' data-rect="0,0,400,300">` +
    `<div data-part="template-filters" data-rect="${flush ? 16 : 17},0,300,36"><div data-rect="${flush ? 16 : 17},0,300,36"></div></div>` +
    `<div data-part="template-body" data-rect="0,40,400,200"><div class="eui-table" data-rect="${tableLeft},40,400,200"></div></div></div></div>`;

  it("expects a flush table on the card's inner edge and a padded table under the filter bar", () => {
    mount(surface(true, 1));
    expect(auditListSurfacesInPage()).toEqual([]);
    mount(surface(true, 17));
    expect(rules(auditListSurfacesInPage())).toEqual(["list-flush-edge"]);
    mount(surface(false, 17));
    expect(auditListSurfacesInPage()).toEqual([]);
    mount(surface(false, 1));
    expect(rules(auditListSurfacesInPage())).toEqual(["list-filter-left"]);
  });

  const withViews = (surfaceKind: string, listRect: string, tabLeft: number) =>
    `<div data-part="template-surface" data-rect="0,0,400,300"><div data-part="card" data-surface="${surfaceKind}" data-style='{"borderLeftWidth":"1px","borderRightWidth":"1px"}' data-rect="0,0,400,300">` +
    `<div data-part="template-views" data-rect="${listRect}"><div role="tablist" data-rect="${listRect}"><button role="tab" data-rect="${tabLeft},0,40,36"></button></div></div>` +
    `<div data-part="template-filters" data-rect="17,40,366,36"><div data-rect="17,40,366,36"></div></div></div></div>`;

  it("expects view tabs to span the framed card's inner edges with the first tab on the filter's left edge", () => {
    mount(withViews("card", "1,0,398,36", 17));
    expect(auditListSurfacesInPage()).toEqual([]);
    mount(withViews("card", "17,0,366,36", 17));
    expect(rules(auditListSurfacesInPage())).toEqual(["list-views-edge", "list-views-edge"]);
    mount(withViews("card", "1,0,398,36", 1));
    expect(rules(auditListSurfacesInPage())).toEqual(["list-views-edge"]);
    // 无框表面(手机)不要求通栏
    mount(withViews("plain", "17,0,366,36", 17));
    expect(auditListSurfacesInPage()).toEqual([]);
  });

  it("measures the tab-list-frame (overflow menu) instead of the inner tablist", () => {
    // overflow="menu":发丝线与 inset 在外层 frame 上,里面的 tablist 只占页签宽度(不到卡片右缘)。
    mount(
      `<div data-part="template-surface" data-rect="0,0,400,300"><div data-part="card" data-surface="card" data-style='{"borderLeftWidth":"1px","borderRightWidth":"1px"}' data-rect="0,0,400,300">` +
        `<div data-part="template-views" data-rect="1,0,398,36"><div data-part="tab-list-frame" data-rect="1,0,398,36"><div role="tablist" data-rect="17,0,200,36"><button role="tab" data-rect="17,0,40,36"></button></div></div></div>` +
        `<div data-part="template-filters" data-rect="17,40,366,36"><div data-rect="17,40,366,36"></div></div></div></div>`,
    );
    expect(auditListSurfacesInPage()).toEqual([]);
  });
});

describe("header gaps", () => {
  const stack = (marginBottom: number) =>
    `<div data-style='{"display":"flex","flexDirection":"column","rowGap":"16px"}' data-rect="0,0,400,200">` +
    `<header data-part="page-header" data-rect="0,0,400,50"></header><div data-rect="0,${50 + marginBottom + 16},400,100"></div></div>`;

  it("flags a page header whose own margin stacks on the parent's gap", () => {
    mount(stack(0));
    expect(auditHeaderGapsInPage()).toEqual([]);
    mount(stack(16));
    const violations = auditHeaderGapsInPage();
    expect(rules(violations)).toEqual(["header-content-gap"]);
    expect(violations[0]?.delta).toBe(16);
  });

  it("uses the fallback gap in a block container and follows the template-header region", () => {
    mount('<div data-rect="0,0,400,200"><header data-part="page-header" data-rect="0,0,400,50"></header><div data-rect="0,66,400,100"></div></div>');
    expect(auditHeaderGapsInPage()).toEqual([]);
    expect(rules(auditHeaderGapsInPage({ fallback: 24 }))).toEqual(["header-content-gap"]);
    mount(
      `<div data-style='{"display":"flex","flexDirection":"column","rowGap":"16px"}' data-rect="0,0,400,200"><div data-part="template-header" data-rect="0,0,400,50">` +
        '<header data-part="page-header" data-rect="0,0,400,50"></header></div><div data-rect="0,66,400,100"></div></div>',
    );
    expect(auditHeaderGapsInPage()).toEqual([]);
  });

  it("expects the density gap of the library margin stack (ui-stack-lg), not the block fallback", () => {
    const marginStack = (cls: string, gap: string, nextTop: number) =>
      `<div class="${cls}" data-style='{"--ui-gap-lg":"${gap}","--ui-gap-md":"8px"}' data-rect="0,0,400,200">` +
      `<header data-part="page-header" data-rect="0,0,400,50"></header><div data-rect="0,${nextTop},400,100"></div></div>`;
    mount(marginStack("ui-stack-lg", "12px", 62));
    expect(auditHeaderGapsInPage()).toEqual([]);
    mount(marginStack("ui-stack-lg", "16px", 66));
    expect(auditHeaderGapsInPage()).toEqual([]);
    mount(marginStack("ui-stack-lg", "12px", 70));
    const violations = auditHeaderGapsInPage();
    expect(rules(violations)).toEqual(["header-content-gap"]);
    expect(violations[0]?.delta).toBe(8);
    mount(marginStack("ui-stack", "12px", 58));
    expect(auditHeaderGapsInPage()).toEqual([]);
  });
});

describe("gutters", () => {
  it("requires a grid's column gap to equal its row gap", () => {
    const grid = (column: string) =>
      `<div data-part="card-grid" data-style='{"display":"grid","columnGap":"${column}","rowGap":"16px"}' data-rect="0,0,400,200"></div>`;
    mount(grid("16px"));
    expect(auditGuttersInPage()).toEqual([]);
    mount(grid("8px"));
    expect(rules(auditGuttersInPage())).toEqual(["gutter-square"]);
  });

  it("requires the workbench's kpi row, columns and stack to share one gap", () => {
    const workbench = (columnsGap: string) =>
      '<div data-template="workbench" data-rect="0,0,400,400">' +
      '<div data-part="template-kpis" data-rect="0,0,400,80"><div data-style=\'{"display":"grid","columnGap":"16px","rowGap":"16px"}\' data-rect="0,0,400,80"><div data-part="stat-grid-item" data-rect="0,0,100,80"></div></div></div>' +
      '<div data-part="template-body" data-rect="0,100,400,300"><div data-part="keep-previous-frame" data-style=\'{"display":"flex","rowGap":"16px"}\' data-rect="0,100,400,300">' +
      `<div data-part="template-columns" data-style='{"display":"grid","rowGap":"${columnsGap}","columnGap":"${columnsGap}"}' data-rect="0,200,400,100"></div></div></div></div>`;
    mount(workbench("16px"));
    expect(auditGuttersInPage()).toEqual([]);
    mount(workbench("12px"));
    expect(rules(auditGuttersInPage())).toContain("gutter-template");
  });

  it("measures the main stack when the workbench has no side column (columns is a plain block)", () => {
    const single = (mainGap: string) =>
      '<div data-template="workbench" data-rect="0,0,400,400">' +
      '<div data-part="template-kpis" data-rect="0,0,400,80"><div data-style=\'{"display":"grid","columnGap":"16px","rowGap":"16px"}\' data-rect="0,0,400,80"><div data-part="stat-grid-item" data-rect="0,0,100,80"></div></div></div>' +
      '<div data-part="template-body" data-rect="0,100,400,300">' +
      `<div data-part="template-columns" data-style='{"display":"block","rowGap":"normal"}' data-rect="0,100,400,300"><div data-part="template-main" data-style='{"display":"flex","rowGap":"${mainGap}"}' data-rect="0,100,400,300"></div></div></div></div>`;
    mount(single("16px"));
    expect(auditGuttersInPage()).toEqual([]);
    mount(single("12px"));
    expect(rules(auditGuttersInPage())).toContain("gutter-template");
  });
});
