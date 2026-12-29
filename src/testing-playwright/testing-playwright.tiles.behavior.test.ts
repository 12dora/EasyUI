// @vitest-environment happy-dom
/**
 * 用户风险(0.104):材料清单这类一排小块,有按钮的块比没按钮的块高,同一排高低不齐;此前巡检不认「小块」,一直放过。
 * 这里核对 `tile-grid-equal-height`:自动发现每个 `data-part="tile-grid"`,同一行相邻块高度差 ≤ 1px 才算齐 ——
 * 含窄屏换行后各行分别量、只有一块的行不量、不可见的块不量、豁免标记生效、与别的网格互不影响;随 `collectAlignmentViolations` 的几何不变量一起跑(次数见 testing-playwright.behavior.test.ts)。
 * happy-dom 不做布局:`data-rect="left,top,width,height"` 喂几何(见 forms-test-support.ts)。
 */
import { describe, expect, it } from "vitest";

import { auditTileGridsInPage } from "./index.mjs";
import { mount, rules, runSerialized, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const tile = (left: number, top: number, width: number, height: number, extra = "") =>
  `<div data-part="tile" data-rect="${left},${top},${width},${height}" ${extra}></div>`;
const grid = (inner: string, extra = "") => `<div data-part="tile-grid" data-rect="0,0,400,200" ${extra}>${inner}</div>`;

describe("tile-grid-equal-height", () => {
  it("passes a row of tiles that are the same height, and tolerates a 1px rounding difference", () => {
    mount(grid(tile(0, 0, 100, 72) + tile(104, 0, 100, 72) + tile(208, 0, 100, 73) + tile(312, 0, 88, 72)));
    expect(auditTileGridsInPage()).toEqual([]);
  });

  it("flags a row whose tiles differ in height (e.g. only the tile with an action grew), naming the tile and the height gap", () => {
    mount(grid(tile(0, 0, 100, 72) + tile(104, 0, 100, 48)));
    const violations = auditTileGridsInPage();
    expect(rules(violations)).toEqual(["tile-grid-equal-height"]);
    expect(violations[0]?.selector).toContain('[data-part="tile"]#0');
    expect(violations[0]?.delta).toBe(24);
    expect(violations[0]?.detail).toContain("tile height 72.0 vs 48.0");
  });

  it("measures each wrapped row on its own: a narrow viewport that wraps 4 tiles into 2 + 2 compares only same-row neighbours", () => {
    // 窄屏:两行两列,行与行高度不同是允许的(只比同一行)。
    mount(grid(tile(0, 0, 190, 72) + tile(200, 0, 190, 72) + tile(0, 80, 190, 96) + tile(200, 80, 190, 96)));
    expect(auditTileGridsInPage()).toEqual([]);
    mount(grid(tile(0, 0, 190, 72) + tile(200, 0, 190, 72) + tile(0, 80, 190, 96) + tile(200, 80, 190, 72)));
    expect(rules(auditTileGridsInPage())).toEqual(["tile-grid-equal-height"]);
  });

  it("finds every tile grid on the page without registration, grids do not influence each other", () => {
    mount(
      grid(tile(0, 0, 100, 72) + tile(104, 0, 100, 72)) +
        grid(tile(0, 300, 100, 72) + tile(104, 300, 100, 48)) +
        grid(tile(0, 500, 100, 24) + tile(104, 500, 100, 96)),
    );
    expect(auditTileGridsInPage()).toHaveLength(2);
  });

  it("does not measure a single tile in a row, hidden tiles or hidden grids, and honours data-align-ignore", () => {
    mount(grid(tile(0, 0, 100, 72) + tile(0, 80, 100, 48)));
    expect(auditTileGridsInPage()).toEqual([]);
    mount(grid(tile(0, 0, 100, 72) + tile(104, 0, 0, 0)));
    expect(auditTileGridsInPage()).toEqual([]);
    mount(`<div data-part="tile-grid" data-rect="0,0,0,0">${tile(0, 0, 100, 72)}${tile(104, 0, 100, 48)}</div>`);
    expect(auditTileGridsInPage()).toEqual([]);
    mount(grid(tile(0, 0, 100, 72) + tile(104, 0, 100, 48), 'data-align-ignore="tile-grid-equal-height"'));
    expect(auditTileGridsInPage()).toEqual([]);
  });

  it("only looks at direct tile children of the grid (a nested tile grid is measured as its own grid)", () => {
    mount(grid(tile(0, 0, 100, 72) + `<div data-part="tile" data-rect="104,0,100,72"><div data-part="tile" data-rect="104,0,100,10"></div></div>`));
    expect(auditTileGridsInPage()).toEqual([]);
  });

  it("is plain serialisable page code (runs through page.evaluate)", () => {
    mount(grid(tile(0, 0, 100, 72) + tile(104, 0, 100, 48)));
    expect(rules(runSerialized(auditTileGridsInPage) as Array<{ rule: string }>)).toEqual(["tile-grid-equal-height"]);
  });
});
