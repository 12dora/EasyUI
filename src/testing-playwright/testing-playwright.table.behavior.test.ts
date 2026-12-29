// @vitest-environment happy-dom
/**
 * 用户风险:表格表头被截断(「钉钉状态」→「钉钉状」)、排序/筛选图标压在标题字上,或表体单元格长文本溢出到右邻列。
 * 验证 `auditTableHeadersInPage`(`table-header-truncated`)与 `auditTableCellsInPage`(`table-cell-overflow`)
 * 的检出、通过与用户手拖列宽(`data-header-resized="true"`)豁免;`auditTableCellControlsInPage`(`table-cell-clipped-control`)
 * 检出被单元格裁掉、看不见也点不到的行内按钮。
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { auditTableCellControlsInPage, auditTableCellsInPage, auditTableHeadersInPage, installKit, installTableKit, type AlignKitWindow } from "./index.mjs";

function mockRect(el: Element, rect: { left: number; top?: number; width: number; height?: number }): void {
  const left = rect.left;
  const top = rect.top ?? 0;
  const width = rect.width;
  const height = rect.height ?? 32;
  el.getBoundingClientRect = () => ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({}),
  });
}

function mockScrollBox(el: Element, clientWidth: number, scrollWidth: number): void {
  Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
  Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
}

beforeEach(() => {
  installKit(1);
  installTableKit();
});

afterEach(() => {
  document.body.innerHTML = "";
  delete (window as AlignKitWindow).__easyAlignKit;
});

describe("auditTableHeadersInPage (table-header-truncated)", () => {
  it("reports when a header title has scrollWidth > clientWidth + 1", () => {
    document.body.innerHTML = `
      <table>
        <thead>
          <tr>
            <th id="th-cut"><span class="ant-table-column-title">钉钉状态</span></th>
            <th id="th-ok"><span class="ant-table-column-title">状态</span></th>
          </tr>
        </thead>
      </table>
    `;
    const cutTh = document.getElementById("th-cut")!;
    const cutTitle = cutTh.querySelector(".ant-table-column-title")!;
    const okTh = document.getElementById("th-ok")!;
    const okTitle = okTh.querySelector(".ant-table-column-title")!;
    mockRect(cutTh, { left: 0, width: 60 });
    mockRect(cutTitle, { left: 8, width: 44 });
    mockScrollBox(cutTitle, 44, 60);
    mockRect(okTh, { left: 60, width: 80 });
    mockRect(okTitle, { left: 68, width: 64 });
    mockScrollBox(okTitle, 64, 30);

    const violations = auditTableHeadersInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ rule: "table-header-truncated", delta: 16 });
    expect(violations[0]?.detail).toContain("钉钉状态");
  });

  it("reports when a header title box overlaps a sort or filter icon", () => {
    document.body.innerHTML = `
      <table>
        <thead>
          <tr>
            <th id="th-overlap">
              <div class="ant-table-filter-column">
                <span class="ant-table-column-title">发票号</span>
                <span class="ant-table-filter-trigger">🔍</span>
              </div>
            </th>
          </tr>
        </thead>
      </table>
    `;
    const th = document.getElementById("th-overlap")!;
    const title = th.querySelector(".ant-table-column-title")!;
    const icon = th.querySelector(".ant-table-filter-trigger")!;
    mockRect(th, { left: 0, width: 64 });
    mockRect(title, { left: 8, width: 48 });
    mockScrollBox(title, 48, 48);
    mockRect(icon, { left: 44, width: 16 });

    const violations = auditTableHeadersInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]?.rule).toBe("table-header-truncated");
    expect(violations[0]?.detail).toContain("overlaps icon");
  });

  it("exempts user-resized columns marked with data-header-resized='true'", () => {
    document.body.innerHTML = `
      <table>
        <thead>
          <tr>
            <th id="th-resized" data-header-resized="true">
              <span data-part="header-title">内部往来单位关联客户编码</span>
            </th>
          </tr>
        </thead>
      </table>
    `;
    const th = document.getElementById("th-resized")!;
    const title = th.querySelector("[data-part='header-title']")!;
    mockRect(th, { left: 0, width: 64 });
    mockRect(title, { left: 8, width: 48 });
    mockScrollBox(title, 48, 168);

    expect(auditTableHeadersInPage()).toEqual([]);
  });
});

describe("auditTableHeadersInPage nested sorter title (0.49)", () => {
  it("measures the innermost title when antd nests sorter inside the filter column title", () => {
    // antd 6 排序 + 筛选:filter-column > title(外层,含 sorters) > sorters > title(内层) + sorter;+ filter-trigger。
    // 实测(陈列站 1440,「合同编号」):外层 277–404 含排序图标 392–404(恒「重叠 12px」),内层 277–388,与图标隔 4px。
    document.body.innerHTML = `
      <table>
        <thead>
          <tr>
            <th id="th-ok">
              <div class="ant-table-filter-column">
                <span class="ant-table-column-title" id="outer-ok">
                  <div class="ant-table-column-sorters">
                    <span class="ant-table-column-title" id="inner-ok">合同编号</span>
                    <span class="ant-table-column-sorter" id="sorter-ok"></span>
                  </div>
                </span>
                <span class="ant-table-filter-trigger" id="trigger-ok"></span>
              </div>
            </th>
            <th id="th-bad">
              <div class="ant-table-filter-column">
                <span class="ant-table-column-title" id="outer-bad">
                  <div class="ant-table-column-sorters">
                    <span class="ant-table-column-title" id="inner-bad">客户</span>
                    <span class="ant-table-column-sorter" id="sorter-bad"></span>
                  </div>
                </span>
                <span class="ant-table-filter-trigger" id="trigger-bad"></span>
              </div>
            </th>
          </tr>
        </thead>
      </table>
    `;
    const byId = (id: string) => document.getElementById(id)!;
    mockRect(byId("th-ok"), { left: 261, width: 171 });
    mockRect(byId("outer-ok"), { left: 277, width: 127 });
    mockScrollBox(byId("outer-ok"), 127, 127);
    mockRect(byId("inner-ok"), { left: 277, width: 111 });
    mockScrollBox(byId("inner-ok"), 111, 111);
    mockRect(byId("sorter-ok"), { left: 392, width: 12 });
    mockRect(byId("trigger-ok"), { left: 408, width: 20 });
    // 反例:内层标题盒真的伸到排序图标底下(布局缺陷),仍要报。
    mockRect(byId("th-bad"), { left: 432, width: 80 });
    mockRect(byId("outer-bad"), { left: 448, width: 40 });
    mockScrollBox(byId("outer-bad"), 40, 40);
    mockRect(byId("inner-bad"), { left: 448, width: 36 });
    mockScrollBox(byId("inner-bad"), 36, 36);
    mockRect(byId("sorter-bad"), { left: 476, width: 12 });
    mockRect(byId("trigger-bad"), { left: 488, width: 20 });

    const violations = auditTableHeadersInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ rule: "table-header-truncated", delta: 8 });
    expect(violations[0]?.detail).toBe('header "客户" overlaps icon by 8.0px');
  });
});

describe("auditTableHeadersInPage bare th content box (0.49)", () => {
  it("measures a bare frozen th by its content box, not scrollWidth inflated by the edge shadow", () => {
    // 实测(陈列站 client-table「单号」):th 248–388,内边距 16/8,文字右缘 292;::after 阴影 30px 画在格外 → scrollWidth 170 > clientWidth 140。
    document.body.innerHTML = `
      <table>
        <thead>
          <tr>
            <th id="th-fix" class="ant-table-cell-fix-start-shadow" style="padding-left: 16px; padding-right: 8px">单号</th>
            <th id="th-cut" class="ant-table-cell-fix-end-shadow" style="padding-left: 8px; padding-right: 8px">内部往来单位关联客户编码</th>
          </tr>
        </thead>
      </table>
    `;
    const fix = document.getElementById("th-fix")!;
    const cut = document.getElementById("th-cut")!;
    mockRect(fix, { left: 248, width: 140 });
    mockScrollBox(fix, 140, 170);
    mockRect(cut, { left: 388, width: 80 });
    mockScrollBox(cut, 80, 200);
    const textSpan = new Map<Node, [number, number]>([[fix.firstChild!, [264, 292]], [cut.firstChild!, [396, 556]]]);
    const original = Range.prototype.getBoundingClientRect;
    let current: Node | null = null;
    const originalSelect = Range.prototype.selectNodeContents;
    Range.prototype.selectNodeContents = function (this: Range, node: Node) {
      current = node;
      originalSelect.call(this, node);
    };
    Range.prototype.getBoundingClientRect = function () {
      const [left, right] = (current && textSpan.get(current)) ?? [0, 0];
      return { left, right, width: right - left, top: 0, bottom: 20, height: 20, x: left, y: 0, toJSON: () => ({}) };
    };
    try {
      const violations = auditTableHeadersInPage();
      // 只有真的越界的那格报:内容右缘 556 − 内容盒右缘 460 = 96。
      expect(violations).toHaveLength(1);
      expect(violations[0]).toMatchObject({ rule: "table-header-truncated", delta: 96 });
      expect(violations[0]?.detail).toContain("内部往来单位关联客户编码");
    } finally {
      Range.prototype.getBoundingClientRect = original;
      Range.prototype.selectNodeContents = originalSelect;
    }
  });
});

describe("auditTableHeadersInPage visible title text (0.49)", () => {
  it("uses only the visible title text and ignores the info tooltip inside the title", () => {
    document.body.innerHTML = `
      <table>
        <thead>
          <tr>
            <th id="th-quality">
              <div class="ant-table-filter-column">
                <span class="ant-table-column-title" id="title-quality">
                  <span class="inline-flex">质量<span data-part="info-tooltip" id="tip"><button aria-label="说明：质量"></button><span hidden>A 高意向：公司明确、规格/用量清楚</span></span></span>
                </span>
                <span class="ant-table-filter-trigger" id="trigger-quality"></span>
              </div>
            </th>
            <th id="th-narrow">
              <div class="ant-table-filter-column">
                <span class="ant-table-column-title" id="title-narrow">
                  <span class="inline-flex">来源<span data-part="info-tooltip"><span hidden>展会 / 官网 / 转介绍</span></span></span>
                </span>
                <span class="ant-table-filter-trigger" id="trigger-narrow"></span>
              </div>
            </th>
          </tr>
        </thead>
      </table>
    `;
    const byId = (id: string) => document.getElementById(id)!;
    mockRect(byId("th-quality"), { left: 0, width: 96 });
    mockRect(byId("title-quality"), { left: 8, width: 60 });
    mockScrollBox(byId("title-quality"), 60, 60);
    mockRect(byId("tip"), { left: 40, width: 14 });
    mockRect(byId("trigger-quality"), { left: 72, width: 20 });
    mockRect(byId("th-narrow"), { left: 96, width: 60 });
    mockRect(byId("title-narrow"), { left: 104, width: 24 });
    mockScrollBox(byId("title-narrow"), 24, 46);
    mockRect(byId("trigger-narrow"), { left: 132, width: 20 });

    const violations = auditTableHeadersInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ rule: "table-header-truncated", delta: 22 });
    expect(violations[0]?.detail).toBe('header "来源" scrollWidth 46px > clientWidth 24px');
  });
});

describe("auditTableCellsInPage (table-cell-overflow)", () => {
  it("reports an unclipped cell whose content extends past the cell right edge, and passes clipped cells", () => {
    document.body.innerHTML = `
      <table>
        <tbody>
          <tr class="ant-table-row">
            <td id="td-leak" style="overflow-x: visible">
              <span id="span-leak">客户编码 CUST-001</span>
            </td>
            <td id="td-clipped" style="overflow-x: hidden">
              <span id="span-clipped">客户编码 CUST-002</span>
            </td>
          </tr>
        </tbody>
      </table>
    `;
    const leakTd = document.getElementById("td-leak")!;
    const leakSpan = document.getElementById("span-leak")!;
    const clippedTd = document.getElementById("td-clipped")!;
    const clippedSpan = document.getElementById("span-clipped")!;

    mockRect(leakTd, { left: 0, width: 80 });
    mockScrollBox(leakTd, 80, 120);
    mockRect(leakSpan, { left: 8, width: 112 });
    mockScrollBox(leakSpan, 112, 112);

    mockRect(clippedTd, { left: 80, width: 80 });
    mockScrollBox(clippedTd, 80, 120);
    mockRect(clippedSpan, { left: 88, width: 112 });

    const violations = auditTableCellsInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ rule: "table-cell-overflow", delta: 40 });
    expect(violations[0]?.detail).toContain("客户编码 CUST-001");
  });
});

describe("auditTableCellControlsInPage (table-cell-clipped-control)", () => {
  it("reports a button pushed outside the cell content box and clipped, and passes fitting or unclipped controls", () => {
    document.body.innerHTML = `
      <table>
        <tbody>
          <tr class="ant-table-row">
            <td id="td-cut" style="overflow-x: hidden; padding-left: 8px; padding-right: 8px">
              <span id="group" style="display: inline-flex"><button id="b1">查看</button><button id="b2">登记</button></span>
            </td>
            <td id="td-fit" style="overflow-x: hidden; padding-left: 8px; padding-right: 8px">
              <button id="b3">查看</button>
            </td>
            <td id="td-open" style="padding-left: 8px; padding-right: 8px">
              <button id="b4">删除</button>
            </td>
          </tr>
        </tbody>
      </table>
    `;
    mockRect(document.getElementById("td-cut")!, { left: 0, width: 120 });
    mockRect(document.getElementById("group")!, { left: 8, width: 140 });
    mockRect(document.getElementById("b1")!, { left: 8, width: 64 });
    mockRect(document.getElementById("b2")!, { left: 76, width: 72 });
    mockRect(document.getElementById("td-fit")!, { left: 120, width: 100 });
    mockRect(document.getElementById("b3")!, { left: 128, width: 64 });
    mockRect(document.getElementById("td-open")!, { left: 220, width: 60 });
    mockRect(document.getElementById("b4")!, { left: 228, width: 64 });

    const violations = auditTableCellControlsInPage();
    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({ rule: "table-cell-clipped-control", delta: 28 });
    expect(violations[0]?.detail).toContain("登记");
  });
});
