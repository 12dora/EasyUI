// @vitest-environment happy-dom
/**
 * 用户风险:紧凑行距下,分区 / 卡片标题离自己的分隔线很远、离上一块很近,读起来属于上面那一块;
 * 或者反过来,首个分区、并排的块、带说明 / 操作换行的标题带被误报。
 * 几何夹具同 `testing-playwright.forms-actions.behavior.test.ts`(假布局见 forms-test-support.ts)。
 */
import { describe, expect, it } from "vitest";

import { auditBlockTitleGapsInPage } from "./index.mjs";
import { mount, rules, useFakeLayout } from "./forms-test-support";

useFakeLayout();

const LINE = `data-style='{"borderBottomWidth":"1px"}'`;

interface Opts {
  /** 上一块下沿到分区顶的距离。 */
  gap: number;
  /** 标题行下沿到分隔线的内边距。 */
  pb: number;
  part?: string;
  attrs?: string;
  /** 额外塞进标题带的行(说明);`extra` 的高度记入标题带。 */
  description?: boolean;
  lineStyle?: string;
  withPrevious?: boolean;
  previousLeft?: number;
}

/** 上一块(0..100)+ 分区(顶 = 100 + gap):标题行 32 高、标题 24 高居中(上距 4),标题带底 = 顶 + 32 + [说明 20] + pb + 1。 */
function stack(opts: Opts) {
  const { gap, pb, part = "section", attrs = "", lineStyle = LINE, previousLeft = 0 } = opts;
  const top = opts.withPrevious === false ? 0 : 100 + gap;
  const previous = opts.withPrevious === false ? "" : `<div data-part="card" data-rect="${previousLeft},0,320,100"></div>`;
  const description = opts.description ? `<p data-part="${part}-description" data-rect="0,${top + 32},320,20">说明</p>` : "";
  const headerHeight = 32 + (opts.description ? 20 : 0) + pb + 1;
  return `<div data-rect="0,0,320,400">
    ${previous}
    <div data-part="${part}" ${attrs} data-rect="0,${top},320,200">
      <header data-part="${part}-header" data-block-header ${lineStyle} data-rect="0,${top},320,${headerHeight}">
        <div data-part="${part}-row" data-rect="0,${top},320,32">
          <div data-part="${part}-heading" data-rect="0,${top},200,32"><h2 data-part="${part}-title" data-block-title data-rect="0,${top + 4},100,24">标题</h2></div>
        </div>
        ${description}
      </header>
    </div>
  </div>`;
}

describe("block-title-gap", () => {
  it("flags a title farther from its own divider than from the block above and reports both numbers", () => {
    // 紧凑档读到的真实数:上一块 → 标题 8(gap 4 + 居中 4),标题 → 分隔线 16(居中 4 + 固定 pb 12)。
    mount(stack({ gap: 4, pb: 12 }));
    const violations = auditBlockTitleGapsInPage();
    expect(rules(violations)).toEqual(["block-title-gap"]);
    expect(violations[0]?.delta).toBe(8);
    expect(violations[0]?.detail).toContain("16.0px above its own divider");
    expect(violations[0]?.detail).toContain("8.0px below the block above");
  });

  it("passes when the title is nearer its own divider (and tolerates 1px)", () => {
    mount(stack({ gap: 12, pb: 4 }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    // 上下相等:仍不报。
    mount(stack({ gap: 8, pb: 8 }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    // 只多 1px:容差内。
    mount(stack({ gap: 8, pb: 9 }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    mount(stack({ gap: 8, pb: 10 }));
    expect(rules(auditBlockTitleGapsInPage())).toEqual(["block-title-gap"]);
  });

  it("covers form-section and card headers too", () => {
    mount(stack({ gap: 0, pb: 12, part: "form-section" }));
    expect(rules(auditBlockTitleGapsInPage())).toEqual(["block-title-gap"]);
    mount(stack({ gap: 0, pb: 12, part: "card" }));
    expect(rules(auditBlockTitleGapsInPage())).toEqual(["block-title-gap"]);
  });

  it("honours data-align-ignore=block-title-gap on the block or an ancestor", () => {
    mount(stack({ gap: 0, pb: 12, attrs: 'data-align-ignore="block-title-gap"' }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    mount(`<div data-align-ignore="block-title-gap">${stack({ gap: 0, pb: 12 })}</div>`);
    expect(auditBlockTitleGapsInPage()).toEqual([]);
  });

  it("skips headers without a divider, a first block, a block not stacked under its neighbour", () => {
    mount(stack({ gap: 0, pb: 12, lineStyle: "" }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    mount(stack({ gap: 0, pb: 12, withPrevious: false }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    // 上一块在左侧另一列(横向不相交):不是正上方。
    mount(stack({ gap: 0, pb: 12, previousLeft: 400 }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
  });

  it("measures from the description row when there is one, and skips a wrapped actions row", () => {
    // 说明下沿 → 分隔线 = pb(4),上方 gap 12 + 4:通过;若仍按标题下沿量会得到 4 + 20 + pb 而误报。
    mount(stack({ gap: 12, pb: 4, description: true }));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
    mount(stack({ gap: 0, pb: 12, description: true }));
    expect(rules(auditBlockTitleGapsInPage())).toEqual(["block-title-gap"]);
    // 操作换到第二行:标题行(row)比标题组(heading)高,不量。
    mount(stack({ gap: 0, pb: 12 }).replace('data-part="section-row" data-rect="0,100,320,32"', 'data-part="section-row" data-rect="0,100,320,72"'));
    expect(auditBlockTitleGapsInPage()).toEqual([]);
  });
});
