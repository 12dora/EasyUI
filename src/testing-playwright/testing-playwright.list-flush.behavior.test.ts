// @vitest-environment happy-dom
/**
 * 用户风险:贴边列表表面(0.87)里首列文字被单元格内联 padding 压到卡片边框上、正文汇总行贴边,巡检却不报(假绿);
 * 或把绝对定位浮层、嵌套卡片、勾选列当成违规(假红)。happy-dom 不做布局,用 `data-rect` / `data-style` 喂几何,
 * 直接执行 `auditListFlushInsetsInPage` 验证 `list-flush-cell-inset` / `list-flush-body-text` 的判定边界。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { auditListFlushInsetsInPage, installKit, type AlignKitWindow } from "./index.mjs";

const STYLE_DEFAULTS = { visibility: "visible", display: "block", position: "static", borderLeftWidth: "0px" };

function rectOf(el: Element) {
  const [left = 0, top = 0, width = 0, height = 0] = (el.getAttribute("data-rect") ?? "").split(",").map(Number);
  return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

function styleOf(el: Element): Record<string, unknown> {
  const own = el.getAttribute("data-style");
  const style: Record<string, string> = { ...STYLE_DEFAULTS, ...(own ? (JSON.parse(own) as Record<string, string>) : {}) };
  return { ...style, getPropertyValue: (name: string) => style[name] ?? "" };
}

function mount(html: string) {
  document.body.innerHTML = html;
  installKit(1);
}

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rectOf(this);
  });
  vi.spyOn(window, "getComputedStyle").mockImplementation((el) => styleOf(el) as unknown as CSSStyleDeclaration);
});

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
  vi.restoreAllMocks();
});

const rules = (violations: Array<{ rule: string }>) => violations.map((v) => v.rule);

describe("flush list insets", () => {
  // 卡片 0..400、左边框 1 → 内缘 1;卡片内边距 16 → 正文文字至少 17;紧凑表格边距 12 → 首列内容至少 13。
  const cells = (cellLeft: number, pad: number, extra = "") =>
    `<div class="eui-table" data-rect="1,80,399,100"><div class="ant-table" data-style='{"--eui-table-edge":"12px"}' data-rect="1,80,399,100"><table>` +
    `<thead class="ant-table-thead"><tr data-rect="1,80,399,20">${extra}<th class="ant-table-cell" data-rect="${cellLeft},80,80,20" data-style='{"paddingLeft":"${pad}px"}'>日期</th><th class="ant-table-cell" data-rect="${cellLeft + 80},80,40,20">甲</th></tr></thead>` +
    `<tbody class="ant-table-tbody"><tr class="ant-table-row" data-rect="1,100,399,20">${extra.replace(/th/g, "td")}<td class="ant-table-cell" data-rect="${cellLeft},100,80,20" data-style='{"paddingLeft":"${pad}px"}'>11-01</td><td class="ant-table-cell" data-rect="${cellLeft + 80},100,40,20">1</td></tr></tbody>` +
    "</table></div></div>";
  const page = (body: string, flush = true) =>
    `<div data-part="template-surface" data-rect="0,0,400,300"><div data-part="card" data-surface="card" ${flush ? 'data-flush="true"' : ""} data-style='{"borderLeftWidth":"1px","--ui-card-pad":"16px"}' data-rect="0,0,400,300">` +
    `<div data-part="template-body" data-rect="1,40,398,200">${body}</div></div></div>`;

  it("passes an inset summary line above a table whose first column keeps the table edge", () => {
    mount(page(`<div data-rect="17,40,366,200"><p data-rect="17,40,300,20">共 3 条</p></div>${cells(1, 12)}`));
    expect(auditListFlushInsetsInPage()).toEqual([]);
  });

  it("flags summary text on the card's inner edge (list-flush-body-text)", () => {
    mount(page(`<p data-rect="1,40,300,20">共 3 条</p>${cells(1, 12)}`));
    const violations = auditListFlushInsetsInPage();
    expect(rules(violations)).toEqual(["list-flush-body-text"]);
    expect(violations[0]?.delta).toBe(16);
    // 元素自己的左内边距算进内容盒
    mount(page(`<p data-rect="1,40,300,20" data-style='{"paddingLeft":"16px"}'>共 3 条</p>`));
    expect(auditListFlushInsetsInPage()).toEqual([]);
  });

  it("flags header and body first data cells whose inline padding drops the table edge (list-flush-cell-inset)", () => {
    mount(page(cells(1, 2)));
    const violations = auditListFlushInsetsInPage();
    expect(rules(violations)).toEqual(["list-flush-cell-inset", "list-flush-cell-inset"]);
    expect(violations[0]?.delta).toBe(10);
  });

  it("measures the first data cell's own padding behind a leading selection column", () => {
    const selection = '<th class="ant-table-cell ant-table-selection-column" data-rect="1,80,32,20"></th>';
    mount(page(cells(33, 12, selection)));
    expect(auditListFlushInsetsInPage()).toEqual([]);
    // 勾选列后面的首个数据格被内联 padding 压到 2px:格子左缘已在卡片内缘右边,但表格边距没了
    mount(page(cells(33, 2, selection)));
    const violations = auditListFlushInsetsInPage();
    expect(rules(violations)).toEqual(["list-flush-cell-inset", "list-flush-cell-inset"]);
    expect(violations[0]?.delta).toBe(10);
  });

  it("skips absolutely positioned text, nested cards and non-flush surfaces", () => {
    mount(page(`<span data-rect="1,40,40,20" data-style='{"position":"absolute"}'>浮层</span><div data-part="card" data-rect="1,40,398,100"><p data-rect="1,40,100,20">卡内</p></div>`));
    expect(auditListFlushInsetsInPage()).toEqual([]);
    mount(page(`<p data-rect="1,40,300,20">共 3 条</p>${cells(1, 2)}`, false));
    expect(auditListFlushInsetsInPage()).toEqual([]);
  });

  it("honours data-align-ignore", () => {
    mount(page(`<p data-rect="1,40,300,20" data-align-ignore="list-flush-body-text">共 3 条</p><div data-align-ignore="*">${cells(1, 2)}</div>`));
    expect(auditListFlushInsetsInPage()).toEqual([]);
  });
});
