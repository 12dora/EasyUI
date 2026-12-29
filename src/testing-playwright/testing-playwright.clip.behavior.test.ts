// @vitest-environment happy-dom
/**
 * 用户风险:筛选行的分段切换右端圆角被削掉、年份框里的字偏上、卡片里的名值小格行距过松、同一行指标卡页脚高低不齐 ——
 * 这些此前巡检都放过(横向可滚动的层被豁免、只比控件盒不看字、只查卡片之间的最小间距)。
 * 这里核对四条新不变量各自的通过 / 违规夹具,以及不该误报的情形(可滚动祖先、整个移出画面、表格单元格、豁免标记)。
 * happy-dom 不做布局:`data-rect` / `data-style` 喂几何,`data-scroll="scrollWidth,clientWidth"` 喂溢出(见 forms-test-support.ts)。
 */
import { describe, expect, it, vi } from "vitest";

import { auditControlClippingInPage, auditControlTextVerticalInPage, auditFactGridGapsInPage, auditStatFootersInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const style = (value: Record<string, string>) => `data-style='${JSON.stringify(value)}'`;
/** 贴边卡片:`overflow: clip` + 4px 余量(Card 缺省),内边距盒 0–400。 */
const card = (inner: string, overflow: Record<string, string> = { overflowX: "clip", overflowClipMargin: "4px" }) =>
  `<div data-part="card" ${style(overflow)} data-rect="0,0,400,100">${inner}</div>`;
const row = (inner: string) => `<div data-part="filter-controls" data-rect="0,0,400,24">${inner}</div>`;
/** 分段切换:根 → 轨道 → 选项行;`scroll` = 选项行的 "scrollWidth,clientWidth"(给了即处于横向滚动)。 */
const segmented = (left: number, width: number, scroll?: string) =>
  `<div data-part="segmented-toggle" data-test-id="quick" data-rect="${left},0,${width},24"><div data-part="segmented-track" data-rect="${left},0,${width},24">` +
  `<div data-part="segmented-scroller" data-rect="${left + 3},3,${width - 6},18" ${scroll ? `${style({ overflowX: "auto" })} data-scroll="${scroll}"` : ""}></div></div></div>`;

describe("control-clipped: 祖先裁掉控件", () => {
  it("flags a filter control whose right edge is cut by the card's overflow clip, once, naming the clipping ancestor", () => {
    mount(card(row(segmented(300, 120))));
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    // 右缘 420,裁剪盒 400 + 4px 余量 = 404。外层(筛选格)报了,里面的轨道不重复报。
    expect(violations[0]?.delta).toBe(16);
    expect(violations[0]?.selector).toContain('[data-part="segmented-toggle"]');
    expect(violations[0]?.detail).toContain("right edge cut 16.0px");
    expect(violations[0]?.detail).toContain('[data-part="card"]');
    expect(violations[0]?.detail).toContain("overflow-x: clip");
  });

  it("passes a control inside the clip margin or at most 1px over, and flags 2px under overflow hidden (the old segmented scroller bug)", () => {
    mount(card(row(segmented(300, 104))));
    expect(auditControlClippingInPage()).toEqual([]);
    const hidden = { overflowX: "hidden" };
    mount(card(row(segmented(300, 101)), hidden));
    expect(auditControlClippingInPage()).toEqual([]);
    mount(card(row(segmented(300, 102)), hidden));
    expect(rules(auditControlClippingInPage())).toEqual(["control-clipped"]);
  });

  it("measures antd shells and native sized inputs anywhere, including a cut on the left and a bordered clip box", () => {
    const wrap = (inner: string) => `<div ${style({ overflowX: "hidden", borderLeftWidth: "1px", borderRightWidth: "1px" })} data-rect="100,0,200,40">${inner}</div>`;
    mount(wrap(`<div class="ant-picker" data-rect="90,4,120,24"><div class="ant-picker-input"><input data-rect="98,5,80,22" /></div></div>`));
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    // 裁剪盒左缘 = 100 + 1px 边框。
    expect(violations[0]?.delta).toBe(11);
    expect(violations[0]?.detail).toContain("left edge cut");
    mount(wrap(`<div class="ant-select" data-rect="150,4,160,24"><input data-rect="158,5,100,22" /></div>`));
    expect(rules(auditControlClippingInPage())).toEqual(["control-clipped"]);
    mount(wrap(`<input data-size="sm" data-rect="150,4,160,24" />`));
    expect(rules(auditControlClippingInPage())).toEqual(["control-clipped"]);
    mount(wrap(`<div class="ant-input-number" data-rect="120,4,100,24"></div>`));
    expect(auditControlClippingInPage()).toEqual([]);
  });

  it("does not flag scrollable ancestors, controls moved fully off-canvas, table cells, hidden controls or data-align-ignore", () => {
    mount(card(row(segmented(300, 160)), { overflowX: "auto" }));
    expect(auditControlClippingInPage()).toEqual([]);
    // 可滚动的层里面够得着:外面再有裁剪层也不追查。
    mount(card(`<div ${style({ overflowX: "scroll" })} data-rect="0,0,400,40">${row(segmented(300, 160))}</div>`));
    expect(auditControlClippingInPage()).toEqual([]);
    mount(card(`<div class="ant-picker" data-rect="420,0,120,24"></div>`, { overflowX: "hidden" }));
    expect(auditControlClippingInPage()).toEqual([]);
    mount(card(`<table><tbody><tr><td data-rect="300,0,100,40"><div class="ant-select" data-rect="304,4,120,24"></div></td></tr></tbody></table>`, { overflowX: "hidden" }));
    expect(auditControlClippingInPage()).toEqual([]);
    mount(card(`<div class="ant-picker" data-rect="0,0,0,0"></div>`, { overflowX: "hidden" }));
    expect(auditControlClippingInPage()).toEqual([]);
    mount(card(`<div data-align-ignore="control-clipped">${row(segmented(300, 160))}</div>`));
    expect(auditControlClippingInPage()).toEqual([]);
  });
});

describe("control-clipped: 滚动祖先不遮住外层的裁剪", () => {
  const scrollport = (width: number, inner: string) => `<div ${style({ overflowX: "auto" })} data-rect="0,0,${width},40">${inner}</div>`;
  const narrowCard = (inner: string) => `<div data-part="card" ${style({ overflowX: "hidden" })} data-rect="0,0,300,100">${inner}</div>`;

  it("flags a control visible in a scrollport whose right part is cut by an outer clipping card", () => {
    // 滚动口 0–320 伸出 300 宽的卡片;日期框 200–315 在滚动口里看得见,却被卡片裁掉 15px,滚动救不回来。
    mount(narrowCard(scrollport(320, `<div class="ant-picker" data-rect="200,4,115,24"></div>`)));
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    expect(violations[0]?.delta).toBe(15);
    expect(violations[0]?.detail).toContain('[data-part="card"]');
  });

  it("exempts only what scrolling can reach: content beyond the scrollport edge, or scrolled fully out of it", () => {
    // 滚动口 0–300 正好在卡片里;日期框 250–370 伸出滚动口的那一段滚一下就到,看得见的 250–300 没被卡片裁。
    mount(narrowCard(scrollport(300, `<div class="ant-picker" data-rect="250,4,120,24"></div>`)));
    expect(auditControlClippingInPage()).toEqual([]);
    // 整个滚出滚动口:不查外层。
    mount(narrowCard(scrollport(320, `<div class="ant-picker" data-rect="330,4,120,24"></div>`)));
    expect(auditControlClippingInPage()).toEqual([]);
    // 伸出滚动口、且滚动口本身被卡片裁:按看得见的那一段(250–320)算,被裁 20px。
    mount(narrowCard(scrollport(320, `<div class="ant-picker" data-rect="250,4,120,24"></div>`)));
    expect(auditControlClippingInPage()[0]?.delta).toBe(20);
  });
});

describe("control-clipped: 筛选控件在自己里面横向滚动", () => {
  it("flags a segmented toggle that scrolls inside a filter row and passes one that fits", () => {
    mount(card(row(segmented(0, 240, "365,234"))));
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    expect(violations[0]?.delta).toBe(131);
    expect(violations[0]?.selector).toContain('[data-part="segmented-toggle"]');
    expect(violations[0]?.detail).toBe("filter control scrolls inside itself: content 365px in 234px");
    mount(card(row(segmented(0, 240, "234,234"))));
    expect(auditControlClippingInPage()).toEqual([]);
    mount(card(row(segmented(0, 240, "235,234"))));
    expect(auditControlClippingInPage()).toEqual([]);
  });

  it("does not flag the supported case: a control intrinsically wider than the whole row is capped to the row and scrolls", () => {
    // 390px 的手机行:五段带计数的快筛本身要 466px,封顶到行宽 390、选项行滚动(data-overflowing)—— 换行解决不了,不报。
    const phoneRow = (inner: string) => `<div data-part="filter-controls" data-rect="0,0,390,56">${inner}</div>`;
    mount(phoneRow(segmented(0, 390, "460,384") + `<button data-part="filter-toggle-chip" data-rect="0,32,60,24"></button>`));
    expect(auditControlClippingInPage()).toEqual([]);
    // 行的内边距计入可用宽:内容盒 366,控件 366 + 76 仍放不下,不报。
    mount(`<div data-part="filter-controls" ${style({ paddingLeft: "12px", paddingRight: "12px" })} data-rect="0,0,390,56">${segmented(12, 366, "436,360")}</div>`);
    expect(auditControlClippingInPage()).toEqual([]);
    // 同一条快筛在 1440 的行里被旁边的控件挤到 300:独占一行放得下(300 + 166 ≤ 1000),报。
    mount(`<div data-part="filter-controls" data-rect="0,0,1000,24">${segmented(0, 300, "460,294")}<input data-size="sm" data-rect="308,0,692,24" /></div>`);
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    expect(violations[0]?.delta).toBe(166);
  });

  it("still flags a control wider than the row when it is squeezed below the row width; exempts it once it fills the row (within 1px)", () => {
    const phoneRow = (inner: string) => `<div data-part="filter-controls" data-rect="0,0,390,24">${inner}</div>`;
    // 本身要 466px(> 390),却被旁边的芯片挤到 300:还没占满整行就滚了,照报。
    mount(phoneRow(segmented(0, 300, "460,294") + `<button data-part="filter-toggle-chip" data-rect="308,0,82,24"></button>`));
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    expect(violations[0]?.delta).toBe(166);
    // 差 2px 没占满:报;差 1px 以内:算占满,不报。
    mount(phoneRow(segmented(0, 388, "460,382")));
    expect(rules(auditControlClippingInPage())).toEqual(["control-clipped"]);
    mount(phoneRow(segmented(0, 389, "460,383")));
    expect(auditControlClippingInPage()).toEqual([]);
  });

  it("flags a filter cell that is itself a horizontal scroller; leaves scrolling toggles outside filter rows alone", () => {
    mount(row(`<div ${style({ overflowX: "auto" })} data-rect="0,0,200,24" data-scroll="320,200"><button data-rect="0,0,320,24"></button></div>`));
    expect(rules(auditControlClippingInPage())).toEqual(["control-clipped"]);
    mount(`<div data-part="card-toolbar" data-rect="0,0,400,24">${segmented(0, 240, "365,234")}</div>`);
    expect(auditControlClippingInPage()).toEqual([]);
  });
});

describe("control-clipped: 选项行按选项本身量(触屏命中区不算内容)", () => {
  it("measures a segmented scroller by its options, not scrollWidth: the coarse-pointer hit area past the last option is not content", () => {
    // 触屏:两个 32px 的选项正好放满 64px 的选项行;最后一个选项的 44px 命中区右侧伸出 6px,scrollWidth 报 70。
    const options = (widths: number[]) => {
      let left = 3;
      return widths.map((width) => `<button data-rect="${(left += width) - width},3,${width},18"></button>`).join("");
    };
    const toggle = (inner: string, scroll: string) =>
      `<div data-part="segmented-toggle" data-test-id="view" data-rect="0,0,70,24"><div data-part="segmented-track" data-rect="0,0,70,24">` +
      `<div data-part="segmented-scroller" ${style({ overflowX: "auto" })} data-rect="3,3,64,18" data-scroll="${scroll}">${inner}</div></div></div>`;
    mount(row(toggle(options([32, 32]), "70,64")));
    expect(auditControlClippingInPage()).toEqual([]);
    // 选项真的放不下(3 × 32 = 96 > 64)照报,溢出量按选项算(32),不含命中区。
    mount(row(toggle(options([32, 32, 32]), "102,64")));
    const violations = auditControlClippingInPage();
    expect(rules(violations)).toEqual(["control-clipped"]);
    expect(violations[0]?.delta).toBe(32);
    expect(violations[0]?.detail).toBe("filter control scrolls inside itself: content 96px in 64px");
  });
});

/** canvas 字体度量:上伸 13 / 下伸 4,字形(数字)上沿 10 / 下沿 0 → 字形中线比行盒中线高 0.5px。 */
function mockMetrics(metrics: object | null = { fontBoundingBoxAscent: 13, fontBoundingBoxDescent: 4, actualBoundingBoxAscent: 10, actualBoundingBoxDescent: 0 }) {
  const ctx = metrics ? { font: "", measureText: () => metrics } : null;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(ctx as never);
}
const picker = (height: number, inputTop: number, attrs = 'value="2026"') =>
  `<div class="ant-picker" data-rect="0,0,120,${height}"><div class="ant-picker-input"><input ${attrs} data-rect="8,${inputTop},80,22" /></div></div>`;
const select = (contentTop: number, inner = "待审批", cls = "ant-select-single") =>
  `<div class="ant-select ${cls}" data-rect="0,0,120,24"><div class="ant-select-content" data-rect="8,${contentTop},80,22">${inner}</div></div>`;

describe("control-text-vertical", () => {
  it("passes a picker whose input line box is centred and flags one whose text sits high, with the offset", () => {
    mockMetrics();
    mount(picker(24, 1));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    // 盒高 32,输入框贴顶(1–23):行盒中线 12,字形中线 11.5,盒中线 16。
    mount(picker(32, 1));
    const violations = auditControlTextVerticalInPage();
    expect(rules(violations)).toEqual(["control-text-vertical"]);
    expect(violations[0]?.delta).toBe(4.5);
    expect(violations[0]?.detail).toBe('text "2026" sits 4.5px above the control centre (limit 2px)');
    expect(violations[0]?.selector).toContain("div#");
  });

  it("allows up to 2px (font metrics) and measures the placeholder when the input is empty", () => {
    mockMetrics();
    mount(picker(24, 2.5));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(picker(24, 4, 'placeholder="请选择年份"'));
    const violations = auditControlTextVerticalInPage();
    expect(rules(violations)).toEqual(["control-text-vertical"]);
    expect(violations[0]?.detail).toContain('"请选择年份" sits 2.5px below');
  });

  it("checks single selects (value layer or placeholder), number inputs and sized native inputs by their content box", () => {
    mockMetrics();
    mount(select(1));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(select(6));
    expect(auditControlTextVerticalInPage()[0]?.detail).toContain('"待审批" sits 4.5px below');
    mount(select(1, `<span class="ant-select-placeholder" data-rect="8,6,80,22">请选择</span>`));
    expect(auditControlTextVerticalInPage()[0]?.detail).toContain('"请选择"');
    mount(`<div class="ant-input-number" data-rect="0,0,90,32"><input value="12.50" data-rect="8,1,60,22" /></div>`);
    expect(rules(auditControlTextVerticalInPage())).toEqual(["control-text-vertical"]);
    const BORDER = { borderTopWidth: "1px", borderBottomWidth: "1px" };
    mount(`<input data-size="sm" value="华东" ${style(BORDER)} data-rect="0,0,100,24" />`);
    expect(auditControlTextVerticalInPage()).toEqual([]);
    // 上内边距 6px 没有对应的下内边距:内容盒 7–23,行盒中线 15。
    mount(`<input data-size="sm" value="华东" ${style({ ...BORDER, paddingTop: "6px" })} data-rect="0,0,100,24" />`);
    expect(auditControlTextVerticalInPage()[0]?.detail).toContain("sits 2.5px below");
  });

  it("falls back to the line-box centre without canvas metrics; skips empty, multi / customize selects, hidden and ignored controls", () => {
    mockMetrics(null);
    mount(picker(24, 1));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(picker(32, 1));
    expect(auditControlTextVerticalInPage()[0]?.delta).toBe(4);
    mount(picker(32, 1, ""));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(select(6, "标签", "ant-select-multiple"));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(select(6, "自定义", "ant-select-single ant-select-customize"));
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(`<div class="ant-picker" data-rect="0,0,0,0"><div class="ant-picker-input"><input value="2026" data-rect="0,0,0,0" /></div></div>`);
    expect(auditControlTextVerticalInPage()).toEqual([]);
    mount(`<div data-align-ignore="control-text-vertical">${picker(32, 1)}</div>`);
    expect(auditControlTextVerticalInPage()).toEqual([]);
  });
});

describe("control-text-vertical: 密文输入", () => {
  it("never reads or reports password / secret inputs, even when badly off-centre", () => {
    mockMetrics();
    const SECRET = "S3cr3t-Pa55w0rd";
    const offCentre = `${style({ borderTopWidth: "1px", borderBottomWidth: "1px", paddingTop: "10px" })} data-rect="0,0,200,32"`;
    const read = vi.fn(() => SECRET);
    const guard = (html: string) => {
      mount(html);
      // 值的读取本身也要拦住:给每个输入框的 value 装上探针。
      for (const input of Array.from(document.querySelectorAll("input"))) Object.defineProperty(input, "value", { configurable: true, get: read });
      return auditControlTextVerticalInPage();
    };
    const cases = [
      `<input data-size="md" type="password" value="${SECRET}" ${offCentre} />`,
      `<input data-size="md" type="text" autocomplete="new-password" value="${SECRET}" ${offCentre} />`,
      `<input data-size="md" autocomplete="one-time-code" value="${SECRET}" ${offCentre} />`,
      `<input data-size="md" data-secret value="${SECRET}" ${offCentre} />`,
      `<div class="ant-input-number" data-rect="0,0,200,32"><input type="password" value="${SECRET}" data-rect="8,1,100,22" /></div>`,
    ];
    for (const html of cases) {
      const violations = guard(html);
      expect(violations).toEqual([]);
      expect(JSON.stringify(violations)).not.toContain(SECRET);
    }
    expect(read).not.toHaveBeenCalled();
    // 对照:同样偏移的明文输入照常报(探针被读到,说明上面的「没读」不是空跑)。
    const plain = guard(`<input data-size="md" type="text" value="订单号" ${offCentre} />`);
    expect(rules(plain)).toEqual(["control-text-vertical"]);
    expect(read).toHaveBeenCalled();
  });
});

const fact = (left: number, top: number) => `<div data-rect="${left},${top},140,40"></div>`;
const factGrid = (secondRowTop: number, vars: Record<string, string> = { "--ui-desc-row-gap": "4px" }) =>
  `<div data-part="fact-grid" ${style(vars)} data-rect="0,0,300,120">${fact(0, 0)}${fact(150, 0)}${fact(0, secondRowTop)}${fact(150, secondRowTop)}</div>`;

describe("fact-grid-gap", () => {
  it("passes rows within --ui-desc-row-gap + 1px and flags a looser grid with both numbers", () => {
    mount(factGrid(44));
    expect(auditFactGridGapsInPage()).toEqual([]);
    mount(factGrid(45));
    expect(auditFactGridGapsInPage()).toEqual([]);
    mount(factGrid(52));
    const violations = auditFactGridGapsInPage();
    expect(rules(violations)).toEqual(["fact-grid-gap"]);
    expect(violations[0]?.delta).toBe(8);
    expect(violations[0]?.detail).toBe("row gap 12.0px vs --ui-desc-row-gap 4.0px");
  });

  it("resolves rem against the root font size, uses the worst gap, and does not judge without the variable or with one row", () => {
    mount(factGrid(52, { "--ui-desc-row-gap": "0.5rem" }));
    expect(rules(auditFactGridGapsInPage())).toEqual(["fact-grid-gap"]);
    mount(factGrid(48, { "--ui-desc-row-gap": "0.5rem" }));
    expect(auditFactGridGapsInPage()).toEqual([]);
    mount(factGrid(52, {}));
    expect(auditFactGridGapsInPage()).toEqual([]);
    mount(`<div data-part="fact-grid" ${style({ "--ui-desc-row-gap": "4px" })} data-rect="0,0,300,40">${fact(0, 0)}${fact(150, 0)}</div>`);
    expect(auditFactGridGapsInPage()).toEqual([]);
    mount(`<div data-align-ignore="fact-grid-gap">${factGrid(52)}</div>`);
    expect(auditFactGridGapsInPage()).toEqual([]);
  });
});

/** 指标卡:格子顶 `top`、高 120;`footerBottom` 不给 = 没有页脚。 */
const stat = (left: number, top: number, footerBottom?: number) =>
  `<div data-part="stat-grid-item" data-rect="${left},${top},200,120"><div data-part="stat-card" data-rect="${left},${top},200,120">` +
  `<div data-part="value" data-rect="${left + 12},${top + 40},100,32"></div>` +
  (footerBottom === undefined ? "" : `<div data-part="footer" data-rect="${left + 12},${footerBottom - 28},176,28"></div>`) +
  `</div></div>`;
const statGrid = (inner: string) => `<div data-part="stat-grid" data-rect="0,0,640,260">${inner}</div>`;

describe("stat-footer-bottom", () => {
  it("passes footers on one bottom line and flags the card whose footer sits elsewhere", () => {
    mount(statGrid(stat(0, 0, 108) + stat(212, 0, 108) + stat(424, 0, 108)));
    expect(auditStatFootersInPage()).toEqual([]);
    mount(statGrid(stat(0, 0, 108) + stat(212, 0, 96) + stat(424, 0, 108)));
    const violations = auditStatFootersInPage();
    expect(rules(violations)).toEqual(["stat-footer-bottom", "stat-footer-bottom"]);
    expect(violations[0]?.delta).toBe(12);
    expect(violations[0]?.detail).toBe("footer bottom 108.0 vs 96.0");
  });

  it("compares per grid row only, ignores cards without a footer and nested footers of other components", () => {
    mount(statGrid(stat(0, 0, 108) + stat(212, 0, 108) + stat(0, 132, 240) + stat(212, 132, 240)));
    expect(auditStatFootersInPage()).toEqual([]);
    mount(statGrid(stat(0, 0, 108) + stat(212, 0)));
    expect(auditStatFootersInPage()).toEqual([]);
    const nested = `<div data-part="stat-grid-item" data-rect="212,0,200,120"><div data-part="stat-card" data-rect="212,0,200,120"><div data-rect="212,0,200,60"><div data-part="footer" data-rect="224,20,100,20"></div></div></div></div>`;
    mount(statGrid(stat(0, 0, 108) + nested));
    expect(auditStatFootersInPage()).toEqual([]);
    mount(`<div data-align-ignore="stat-footer-bottom">${statGrid(stat(0, 0, 108) + stat(212, 0, 96))}</div>`);
    expect(auditStatFootersInPage()).toEqual([]);
  });
});
