// @vitest-environment happy-dom
/**
 * 用户风险:表头文字被挤到 0px 宽(整个看不见)、排序 / 筛选图标被外层标题或单元格裁掉、宿主标题里的 `.truncate` 子元素截断、
 * 右对齐表头向左越界,而巡检不报;冻结列边缘格(表头与表体)的 30px `::after` 阴影撑大 `scrollWidth` 被误报。
 * 验证 `auditTableHeadersInPage` / `auditTableCellsInPage` 按 `installTableKit` 的量法(0.49)检出这些真实截断、放过阴影。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { auditTableCellsInPage, auditTableHeadersInPage, installKit, installTableKit, type AlignKitWindow } from "./index.mjs";

function mockRect(el: Element, rect: { left: number; width: number }): void {
  const { left, width } = rect;
  el.getBoundingClientRect = () => ({ left, top: 0, width, height: 32, right: left + width, bottom: 32, x: left, y: 0, toJSON: () => ({}) });
}

function mockScrollBox(el: Element, clientWidth: number, scrollWidth: number): void {
  Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
}

/** happy-dom 不排版:按文字节点给 Range 盒(left / right)。 */
function mockTextRanges(spans: Map<Node, { left: number; right: number }>): () => void {
  const originalRect = Range.prototype.getBoundingClientRect;
  const originalSelect = Range.prototype.selectNodeContents;
  let current: Node | null = null;
  Range.prototype.selectNodeContents = function (this: Range, node: Node) {
    current = node;
    originalSelect.call(this, node);
  };
  Range.prototype.getBoundingClientRect = function () {
    const span = (current && spans.get(current)) ?? { left: 0, right: 0 };
    const width = span.right - span.left;
    return { left: span.left, right: span.right, width, top: 0, bottom: 20, height: 20, x: span.left, y: 0, toJSON: () => ({}) };
  };
  return () => {
    Range.prototype.getBoundingClientRect = originalRect;
    Range.prototype.selectNodeContents = originalSelect;
  };
}

const byId = (id: string) => document.getElementById(id)!;

/** antd 6 排序 + 筛选同列的表头结构。 */
const SORT_FILTER_TH = `
  <table><thead><tr>
    <th id="th">
      <div class="ant-table-filter-column">
        <span class="ant-table-column-title" id="outer" style="overflow-x: hidden">
          <div class="ant-table-column-sorters">
            <span class="ant-table-column-title" id="inner" style="overflow-x: hidden; display: block">客户</span>
            <span class="ant-table-column-sorter" id="sorter"></span>
          </div>
        </span>
        <span class="ant-table-filter-trigger" id="trigger"></span>
      </div>
    </th>
  </tr></thead></table>
`;

beforeEach(() => {
  installKit(1);
  installTableKit();
});

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
});

describe("table header collapsed / clipped (0.49)", () => {
  it("reports a title squeezed to 0px wide", () => {
    document.body.innerHTML = SORT_FILTER_TH;
    mockRect(byId("th"), { left: 0, width: 56 });
    mockRect(byId("outer"), { left: 8, width: 16 });
    mockScrollBox(byId("outer"), 16, 16);
    mockRect(byId("inner"), { left: 8, width: 0 });
    mockScrollBox(byId("inner"), 0, 28);
    mockRect(byId("sorter"), { left: 12, width: 12 });
    mockRect(byId("trigger"), { left: 28, width: 20 });

    const violations = auditTableHeadersInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ rule: "table-header-truncated", delta: 28 });
    expect(violations[0]?.detail).toBe('header "客户" scrollWidth 28px > clientWidth 0px');
  });

  it("reports a sorter icon clipped by the outer title, and an icon sticking out of the th", () => {
    document.body.innerHTML = SORT_FILTER_TH;
    mockRect(byId("th"), { left: 0, width: 60 });
    mockRect(byId("outer"), { left: 8, width: 20 });
    mockScrollBox(byId("outer"), 20, 20);
    mockRect(byId("inner"), { left: 8, width: 12 });
    mockScrollBox(byId("inner"), 12, 12);
    mockRect(byId("sorter"), { left: 24, width: 12 });
    mockRect(byId("trigger"), { left: 32, width: 20 });

    expect(auditTableHeadersInPage()).toEqual([expect.objectContaining({ delta: 8, detail: 'header "客户" icon clipped by 8.0px' })]);

    mockRect(byId("outer"), { left: 8, width: 32 });
    mockRect(byId("trigger"), { left: 48, width: 20 });
    expect(auditTableHeadersInPage()).toEqual([expect.objectContaining({ delta: 8, detail: 'header "客户" icon clipped by 8.0px' })]);
  });

  it("reports a host title whose inner .truncate span is cut while the title box itself fits", () => {
    document.body.innerHTML = `
      <table><thead><tr>
        <th id="th">
          <div class="ant-table-filter-column">
            <span class="ant-table-column-title" id="title" style="overflow-x: hidden">
              <span class="flex"><span class="truncate" id="cut" style="overflow-x: hidden">当前审批人</span><span data-part="info-tooltip" id="tip"></span></span>
            </span>
            <span class="ant-table-filter-trigger" id="trigger"></span>
          </div>
        </th>
      </tr></thead></table>
    `;
    mockRect(byId("th"), { left: 0, width: 96 });
    mockRect(byId("title"), { left: 8, width: 56 });
    mockScrollBox(byId("title"), 56, 56);
    mockRect(byId("cut"), { left: 8, width: 38 });
    mockScrollBox(byId("cut"), 38, 70);
    mockRect(byId("tip"), { left: 50, width: 14 });
    mockRect(byId("trigger"), { left: 68, width: 20 });

    const violations = auditTableHeadersInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ delta: 32, detail: 'header "当前审批人" scrollWidth 70px > clientWidth 38px' });
  });
});

describe("bare th and frozen-shadow cells (0.49)", () => {
  it("reports a right-aligned bare th whose text overflows to the left", () => {
    document.body.innerHTML = `<table><thead><tr><th id="th" style="padding-left: 8px; padding-right: 8px; text-align: right">已发货（吨）</th></tr></thead></table>`;
    const th = byId("th");
    mockRect(th, { left: 100, width: 60 });
    mockScrollBox(th, 60, 60);
    const restore = mockTextRanges(new Map([[th.firstChild!, { left: 72, right: 152 }]]));
    try {
      expect(auditTableHeadersInPage()).toEqual([expect.objectContaining({ delta: 36, detail: 'header "已发货（吨）" content 80.0px > box 44.0px' })]);
    } finally {
      restore();
    }
  });

  it("ignores the 30px edge shadow on a frozen td but still reports its real text overflow", () => {
    document.body.innerHTML = `
      <table><tbody><tr class="ant-table-row">
        <td id="fits" class="ant-table-cell-fix-start-shadow"><span id="span">CUST-001</span></td>
        <td id="leaks" class="ant-table-cell-fix-end-shadow">内部往来单位关联客户编码</td>
      </tr></tbody></table>
    `;
    mockRect(byId("fits"), { left: 0, width: 120 });
    mockScrollBox(byId("fits"), 120, 150);
    mockRect(byId("span"), { left: 8, width: 64 });
    mockScrollBox(byId("span"), 64, 64);
    const leaks = byId("leaks");
    mockRect(leaks, { left: 120, width: 80 });
    mockScrollBox(leaks, 80, 200);
    const restore = mockTextRanges(new Map([[leaks.firstChild!, { left: 128, right: 296 }]]));
    try {
      const violations = auditTableCellsInPage();
      expect(violations).toHaveLength(1);
      expect(violations[0]).toMatchObject({ rule: "table-cell-overflow", delta: 96 });
      expect(violations[0]?.detail).toContain("内部往来单位关联客户编码");
    } finally {
      restore();
    }
  });
});
